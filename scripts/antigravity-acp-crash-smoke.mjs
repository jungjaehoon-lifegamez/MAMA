// Build mama-core and standalone, then run with AGY_BIN pointing to the signed-in official CLI.
// Parent and workers use a temporary SQLite mailbox. SIGKILL targets only the worker process group.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { appendFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createCatalog, createDispatcher, startRuntime } from '../packages/mama-core/dist/index.js';
import { NodeSQLiteAdapter } from '../packages/mama-core/dist/db-adapter/node-sqlite-adapter.js';
import { AntigravityModelRunner } from '../packages/mama-core/dist/runtime/drivers/antigravity-model-runner.js';

const principalId = 'probe';
const channelKey = 'probe-channel';

async function waitUntil(check, description) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(50);
  }
  throw new Error('Timed out waiting for ' + description);
}

async function worker(phase, dir) {
  const cwd = join(dir, 'workspace');
  await mkdir(cwd, { recursive: true });
  const ledger = join(dir, 'external-effect');
  const db = new NodeSQLiteAdapter({ dbPath: join(dir, 'mailbox.db') });
  db.connect();
  db.runMigrations(fileURLToPath(new URL('../packages/mama-core/db/migrations', import.meta.url)));
  const agent = new AntigravityModelRunner({
    command: process.env.AGY_BIN || 'agy',
    workspaceDir: cwd,
    registryDir: join(dir, 'registry'),
    processEnv: process.env,
    mcpServers: [
      {
        name: 'fixture',
        command: process.execPath,
        args: [fileURLToPath(new URL('./antigravity-acp-smoke.mjs', import.meta.url)), '--fixture'],
        env: [{ name: 'FIXTURE_LEDGER', value: ledger }],
      },
    ],
    choosePermission({ toolCall, options }) {
      if (toolCall?.title?.includes('record_receipt'))
        return options?.find((option) => option.kind === 'allow_once')?.optionId;
    },
  });
  const catalog = createCatalog([]);
  let promptError;
  const runtime = await startRuntime({
    paths: { socketPath: join(dir, 'runtime.sock') },
    reclaimStaleSocket: true,
    catalog,
    dispatch: createDispatcher(catalog),
    principals: [
      {
        access: { principalId, agentId: 'probe', scopes: [], actions: [] },
        credentialPath: join(dir, 'credential'),
      },
    ],
    mailbox: { adapter: db },
    delivery: {
      intervalMs: 50,
      async deliver(row, context) {
        const result = await agent.prompt(
          row.payload.text,
          {
            ...context,
            onError(error) {
              promptError = error;
            },
          },
          { sessionKey: row.channelKey, nativeInputId: context.nativeInputId }
        );
        await appendFile(
          join(dir, 'answers'),
          JSON.stringify([row.stimulusId, result.response]) + '\n'
        );
      },
    },
  });
  const accept = (id, text) =>
    runtime.accept({
      id,
      kind: 'owner_message',
      principalId,
      channelKey,
      occurredAt: Date.now(),
      payload: { text },
    });
  const read = (id) => runtime.mailbox.readInput(id, principalId);
  try {
    if (phase === 'before-crash') {
      accept(
        'first',
        'Call the fixture MCP record_receipt tool exactly once and wait for its result.'
      );
      await waitUntil(async () => {
        if (promptError) throw promptError;
        assert.notEqual(
          read('first').status,
          'acked',
          'First turn ended without its fixture effect'
        );
        try {
          return (await readFile(ledger, 'utf8')) === 'recorded\n';
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
          return false;
        }
      }, 'external effect before the tool returns');
      assert.equal(read('first').nativeDelivery.state, 'dispatching');
      assert.equal(read('first').nativeDelivery.receipt, null);
      accept('second', 'Only reply with the exact word QUEUEDPROOF. Do not call any tools.');
      await waitUntil(
        () => read('second').nativeDelivery?.state === 'prepared',
        'queued input admission'
      );
      const queued = read('second').nativeDelivery;
      assert.equal(queued.dispatch, null);
      process.send({ queuedInputId: queued.invocationId });
      // The parent now kills this process, the CLI and the held MCP tool together.
      await new Promise(() => {});
    } else {
      await waitUntil(() => {
        if (promptError) throw promptError;
        return read('second')?.status === 'acked';
      }, 'restarted worker to finish queued input');
      const first = read('first').nativeDelivery;
      const second = read('second').nativeDelivery;
      assert.equal(first.dispatch.backend, 'antigravity');
      assert.ok(['dispatching', 'uncertain'].includes(first.state));
      assert.equal(first.receipt, null);
      assert.equal(second.state, 'settled');
      assert.equal(second.receipt.acknowledgement, 'prompt_response');
      assert.equal(second.receipt.sessionId, first.dispatch.sessionId);
      assert.notEqual(second.receipt.inputId, first.dispatch.inputId);
      assert.equal(second.receipt.inputId, process.env.QUEUED_INPUT_ID);
      assert.equal(accept('first', read('first').payload.text).state, 'duplicate');
      await runtime.drainOnce();
      assert.equal(await readFile(ledger, 'utf8'), 'recorded\n');
      const answers = (await readFile(join(dir, 'answers'), 'utf8'))
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      assert.equal(answers.length, 1);
      assert.equal(answers[0][0], 'second');
      assert.equal(answers[0][1].trim(), 'QUEUEDPROOF');
    }
  } finally {
    await agent.stop();
    await runtime.stop();
    db.disconnect();
  }
}

function launch(phase, dir, extraEnv = {}) {
  const child = fork(fileURLToPath(import.meta.url), [phase, dir], {
    detached: true,
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, ...extraEnv },
  });
  return { child, exit: once(child, 'exit') };
}

async function checkCrash() {
  const dir = await mkdtemp(join(tmpdir(), 'agy-crash-'));
  let active;
  try {
    active = launch('before-crash', dir);
    const [message] = await Promise.race([
      once(active.child, 'message'),
      active.exit.then(([code, signal]) => {
        throw new Error('First worker exited early ' + (signal || code));
      }),
    ]);
    assert.ok(message.queuedInputId);
    process.kill(-active.child.pid, 'SIGKILL');
    assert.deepEqual(await active.exit, [null, 'SIGKILL']);
    active = undefined;
    active = launch('after-crash', dir, { QUEUED_INPUT_ID: message.queuedInputId });
    assert.deepEqual(await active.exit, [0, null]);
    console.log(
      'One external effect after SIGKILL and restart. The queued input retained its UUID, resumed the same session and received a separate ACP response.'
    );
  } finally {
    if (active && active.child.exitCode === null && active.child.signalCode === null) {
      process.kill(-active.child.pid, 'SIGKILL');
      await active.exit;
    }
    await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[2]) await worker(process.argv[2], process.argv[3]);
else await checkCrash();
