// Run with AGY_BIN pointing to the official CLI. Uses synthetic data and the CLI's own login.
import assert from 'node:assert/strict';
import { connectAntigravityAcp } from '../packages/mama-core/dist/runtime/drivers/antigravity-acp-client.js';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { createCatalog, createDispatcher, startRuntime } from '../packages/mama-core/dist/index.js';
import { codeActRegistration } from '../packages/standalone/dist/api/code-act-actions.js';

const send = (stream, message) =>
  stream.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');

async function serveFixture() {
  for await (const line of createInterface({ input: process.stdin })) {
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) continue;
    let result;
    if (method === 'initialize') {
      result = {
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'fixture', version: '1' },
      };
    } else if (method === 'tools/list') {
      result = {
        tools: [
          {
            name: 'record_receipt',
            description: 'Record a synthetic receipt for the interruption check.',
            inputSchema: { type: 'object', properties: {} },
          },
        ],
      };
    } else if (method === 'tools/call' && params.name === 'record_receipt') {
      await appendFile(process.env.FIXTURE_LEDGER, 'recorded\n');
      // Hold the reply until the caller cancels the turn, after the effect is durable.
      continue;
    } else if (method === 'ping') {
      result = {};
    } else {
      send(process.stdout, { id, error: { code: -32601, message: 'Unsupported method' } });
      continue;
    }
    send(process.stdout, { id, result });
  }
}

function connect(cwd) {
  let answer = '';
  const client = connectAntigravityAcp({
    command: process.env.AGY_BIN || 'agy',
    cwd,
    env: process.env,
    requestTimeoutMs: 90000,
    onUpdate({ update }) {
      if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text')
        answer += update.content.text;
    },
    choosePermission({ options, toolCall }) {
      if (/(?:code_act|record_receipt)/.test(toolCall?.title ?? ''))
        return options?.find((option) => option.kind === 'allow_once')?.optionId;
    },
  });
  const { request } = client;
  return {
    ...client,
    initialize: () => request('initialize', { protocolVersion: 1, clientCapabilities: {} }),
    async prompt(sessionId, text) {
      answer = '';
      const result = await request('session/prompt', {
        sessionId,
        prompt: [{ type: 'text', text }],
      });
      assert.equal(result.stopReason, 'end_turn');
      return answer;
    },
  };
}

async function smoke() {
  const cwd = await mkdtemp(join(tmpdir(), 'mama-agy-acp-'));
  const receipt = randomUUID();
  let currentReceipt = receipt;
  const ledger = join(cwd, 'ledger');
  const principalId = 'probe';
  const credentialPath = join(cwd, 'runtime', 'credential');
  const socketPath = join(cwd, 'runtime.sock');
  let sessionId;
  let calls = 0;
  let dispatcher;
  const catalog = createCatalog([
    codeActRegistration(() => dispatcher),
    {
      contract: {
        name: 'receipt.read',
        summary: 'Read the synthetic receipt',
        inputSchema: { type: 'object', properties: {} },
      },
      exec: (_input, context) => {
        assert.equal(context.access.principalId, principalId);
        assert.equal(context.session?.nativeCaller?.session_id, sessionId);
        assert.ok(context.session?.nativeCaller?.tool_use_id);
        calls++;
        return currentReceipt;
      },
    },
  ]);
  dispatcher = createDispatcher(catalog);
  const runtime = await startRuntime({
    paths: { socketPath },
    catalog,
    dispatch: dispatcher,
    sessionFacts(access, req) {
      if (req.kind !== 'call') return;
      assert.equal(access.principalId, principalId);
      const caller = req.session?.nativeCaller;
      assert.ok(sessionId && caller?.session_id === sessionId && !caller.agent_id);
      return { nativeCaller: caller };
    },
    principals: [
      {
        access: {
          principalId,
          agentId: 'probe',
          scopes: [],
          actions: ['code_act', 'receipt.read'],
        },
        credentialPath,
      },
    ],
  });
  const params = {
    cwd,
    mcpServers: [
      {
        name: 'mama',
        command: process.execPath,
        args: [
          fileURLToPath(
            new URL('../packages/standalone/dist/runtime/action-mcp-server.js', import.meta.url)
          ),
          '--antigravity',
        ],
        env: [
          { name: 'MAMA_HOME', value: cwd },
          { name: 'MAMA_SOCKET_PATH', value: socketPath },
          { name: 'MAMA_SESSION_CREDENTIAL_PATH', value: credentialPath },
        ],
      },
      {
        name: 'fixture',
        command: process.execPath,
        args: [fileURLToPath(import.meta.url), '--fixture'],
        env: [{ name: 'FIXTURE_LEDGER', value: ledger }],
      },
    ],
  };
  let client = connect(cwd);
  try {
    const hello = await client.initialize();
    console.log('ACP initialized', hello.agentInfo?.version);
    ({ sessionId } = await client.request('session/new', params));
    assert.ok(sessionId);
    console.log('Session created');
    const answer = await client.prompt(
      sessionId,
      'Use the mama MCP code_act tool once with code: return await receipt.read({}). Reply with the exact receipt.'
    );
    assert.ok(answer.includes(receipt), 'MCP receipt missing: ' + answer.slice(0, 400));
    assert.equal(calls, 1);
    console.log('MAMA action receipt and caller verified');
    const inFlight = client.request('session/prompt', {
      sessionId,
      prompt: [{ type: 'text', text: 'Call record_receipt exactly once.' }],
    });
    const deadline = Date.now() + 60_000;
    const effect = async () => {
      while (Date.now() < deadline) {
        try {
          if (await readFile(ledger, 'utf8')) return;
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        await delay(100);
      }
      throw new Error('No effect recorded before timeout');
    };
    await Promise.race([
      effect(),
      inFlight.then(() => {
        throw new Error('Turn completed before cancellation');
      }),
    ]);
    client.cancel(sessionId);
    assert.equal((await inFlight).stopReason, 'cancelled');
    console.log('Turn cancelled after fixture committed');
    await client.stop();
    client = connect(cwd);
    await client.initialize();
    currentReceipt = randomUUID();
    await client.request('session/load', { cwd, mcpServers: [params.mcpServers[0]], sessionId });
    const resumed = await client.prompt(
      sessionId,
      'Read the new receipt from MAMA using receipt.read({}). Return both the old receipt from history and the new receipt.'
    );
    assert.ok(resumed.includes(receipt), 'Receipt missing from conversation after restart');
    assert.ok(resumed.includes(currentReceipt), 'Fresh receipt missing from resumed MAMA action');
    assert.equal(calls, 2);
    assert.equal(await readFile(ledger, 'utf8'), 'recorded\n');
    console.log('Conversation survived process restart, one effect recorded');
  } finally {
    await client.stop();
    await runtime.stop();
    await rm(cwd, { recursive: true, force: true });
  }
}

if (process.argv.includes('--fixture')) await serveFixture();
else await smoke();
