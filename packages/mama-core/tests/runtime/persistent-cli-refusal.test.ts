import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NodeSQLiteAdapter } from '../../src/db-adapter/node-sqlite-adapter.js';
import type { DatabaseAdapter } from '../../src/db-manager.js';
import { createCatalog } from '../../src/api/catalog.js';
import { createDispatcher } from '../../src/api/dispatch.js';
import { PersistentClaudeProcess } from '../../src/runtime/drivers/persistent-cli-process.js';
import {
  NativeTurnRefusedError,
  type IModelRunner,
  type PromptCallbacks,
} from '../../src/runtime/drivers/types.js';
import { createNativeSessionRunner } from '../../src/runtime/native-turn.js';
import { startRuntime, type RuntimeRefusal } from '../../src/runtime/runtime.js';
import { SessionPool } from '../../src/runtime/session-pool.js';

const SESSION = 'fixture-session';
const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const close of cleanup.splice(0).reverse()) await close();
});

type Event = Record<string, unknown>;

class FakeChild extends EventEmitter {
  onInput: (uuid: string) => void = () => {};
  stdin = {
    writable: true,
    write: (line: string) => {
      this.onInput((JSON.parse(line) as { uuid: string }).uuid);
      return true;
    },
  };
  kill(): boolean {
    return true;
  }
}

/** A live process whose CLI answers each input with its echo and then `reply()`. */
function processAnswering(reply: () => Event[]) {
  const proc = new PersistentClaudeProcess({
    sessionId: SESSION,
    workspaceDir: '/tmp/fixture-workspace',
    requestTimeout: 60_000,
  });
  const internal = proc as unknown as {
    process: FakeChild;
    state: string;
    handleStdout(chunk: Buffer): void;
  };
  const child = new FakeChild();
  internal.process = child;
  internal.state = 'idle';
  const emit = (event: Event) => internal.handleStdout(Buffer.from(`${JSON.stringify(event)}\n`));
  child.onInput = (uuid) =>
    setImmediate(() => {
      emit({
        type: 'user',
        uuid,
        session_id: SESSION,
        parent_tool_use_id: null,
        message: { role: 'user', content: 'fixture' },
      });
      for (const event of reply()) emit(event);
    });
  return proc;
}

const failedResult = (text: string): Event => ({
  type: 'result',
  subtype: 'success',
  is_error: true,
  session_id: SESSION,
  result: text,
  usage: { input_tokens: 0, output_tokens: 0 },
});
const answeredResult = (text: string): Event => ({
  type: 'result',
  subtype: 'success',
  session_id: SESSION,
  result: text,
  usage: { input_tokens: 1, output_tokens: 1 },
});
const errorMessage = (error: string, text: string): Event => ({
  type: 'assistant',
  parent_tool_use_id: null,
  session_id: SESSION,
  error,
  message: { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text }] },
});
/** The signed-out stream after the echo, as reproduced with this driver's core flags. */
const SIGNED_OUT: Event[] = [
  errorMessage('authentication_failed', 'Not logged in, please run /login'),
  failedResult('Not logged in, please run /login'),
];
const limitEvent = (windows: Record<string, { utilization: number; resetsAt: number }>): Event => ({
  type: 'rate_limit_event',
  rate_limit_info: { unifiedWindows: windows },
});
const toolUse = (id: string, name: string): Event => ({
  type: 'assistant',
  parent_tool_use_id: null,
  message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input: {} }] },
});
const toolResult = (id: string, content: string): Event => ({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] },
});

const send = (proc: PersistentClaudeProcess) =>
  proc.sendMessage('fixture', { onAccepted: () => {} }).catch((error: unknown) => error);

describe('a Claude turn the provider refused', () => {
  it('reports a signed-out CLI as a sign-in refusal', async () => {
    const failure = await send(processAnswering(() => SIGNED_OUT));
    expect(failure).toBeInstanceOf(NativeTurnRefusedError);
    expect(failure).toMatchObject({
      reason: 'sign_in',
      message: 'Not logged in, please run /login',
      resetsAt: undefined,
    });
  });

  // `rate_limit` (status 429) was seen only in CLI session transcripts, never in this stream:
  // that it arrives in the same shape as `authentication_failed` is an assumption of this test.
  it('reports a rate limit as a usage-limit refusal with the exhausted window reset', async () => {
    const failure = await send(
      processAnswering(() => [
        limitEvent({
          five_hour: { utilization: 1, resetsAt: 2_000 },
          seven_day: { utilization: 0.4, resetsAt: 9_000 },
        }),
        errorMessage('rate_limit', 'fixture limit text'),
        failedResult('fixture limit text'),
      ])
    );
    expect(failure).toBeInstanceOf(NativeTurnRefusedError);
    expect(failure).toMatchObject({ reason: 'usage_limit', resetsAt: 2_000_000 });
  });

  it('classifies by the error field, never by the message text', async () => {
    const other = await send(
      processAnswering(() => [
        errorMessage('server_error', 'Not logged in, please run /login'),
        failedResult('Not logged in, please run /login'),
      ])
    );
    expect(other).toBeInstanceOf(Error);
    expect(other).not.toBeInstanceOf(NativeTurnRefusedError);
  });

  it('does not carry an earlier error past a later answer in the same turn', async () => {
    const failure = await send(
      processAnswering(() => [
        SIGNED_OUT[0]!,
        {
          type: 'assistant',
          parent_tool_use_id: null,
          message: { role: 'assistant', content: [{ type: 'text', text: 'partial' }] },
        },
        failedResult('failed later'),
      ])
    );
    expect(failure).not.toBeInstanceOf(NativeTurnRefusedError);
  });

  it.each([
    ['an open tool use', [toolUse('call-1', 'Read')]],
    ['a completed tool exchange', [toolUse('call-1', 'Read'), toolResult('call-1', 'text')]],
  ])('keeps the ordinary failure after %s', async (_name, ran) => {
    const failure = await send(processAnswering(() => [...ran, ...SIGNED_OUT]));
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(NativeTurnRefusedError);
  });

  it('keeps the ordinary failure while a child agent of an earlier turn still runs', async () => {
    const replies = [
      [
        toolUse('agent-1', 'Agent'),
        toolResult('agent-1', 'Async agent launched successfully. agentId: child-1'),
        answeredResult('started'),
      ],
      SIGNED_OUT,
    ];
    const proc = processAnswering(() => replies.shift()!);
    await proc.sendMessage('fixture');
    expect(proc.hasLiveBackgroundAgents()).toBe(true);
    expect(await send(proc)).not.toBeInstanceOf(NativeTurnRefusedError);
  });
});

/** The driver behind the real turn runner and the real mailbox runtime. */
async function boot(reply: () => Event[]) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'claude-refusal-'));
  cleanup.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = new NodeSQLiteAdapter({ dbPath: join(dir, 'core.db') }) as unknown as DatabaseAdapter;
  db.connect();
  db.runMigrations(join(__dirname, '../../db/migrations'));
  cleanup.push(() => db.disconnect());
  const proc = processAnswering(reply);
  const pool = new SessionPool();
  cleanup.push(() => pool.dispose());
  const agent = {
    backendType: 'claude' as const,
    supportsNativeSubagents: false,
    prompt: (text: string, callbacks?: PromptCallbacks, options?: { nativeInputId?: string }) =>
      proc.sendMessage(text, callbacks, options?.nativeInputId),
    stop: vi.fn(),
  } as unknown as IModelRunner;
  const runner = createNativeSessionRunner<Record<string, never>>({
    agent,
    backend: 'claude',
    model: 'test-model',
    maxTurns: 30,
    isGatewayMode: false,
    runTokenBudget: 0,
    sessionPool: pool,
    turnPolicy: () => ({ channelKey: 'test-lane', systemLayers: [] }),
    executionContext: () => null,
    hostToolDefinitions: () => [],
    callTool: async () => ({ success: true }),
  });
  const refused: RuntimeRefusal[] = [];
  const uncertain: string[] = [];
  const catalog = createCatalog([]);
  const runtime = await startRuntime({
    paths: { socketPath: join(dir, 'runtime.sock') },
    catalog,
    dispatch: createDispatcher(catalog),
    principals: [
      {
        access: { principalId: 'owner', agentId: 'agent', scopes: [], actions: [] },
        credentialPath: join(dir, 'credential'),
      },
    ],
    mailbox: { adapter: db },
    nativeSession: {
      stop: async () => {},
      runTurn: (content, request) =>
        runner.runTurn(content, { ...request, sessionKey: 'test-lane' }),
    },
    delivery: {
      intervalMs: 0,
      deliver: async (_row, context) => {
        await runtime.runNative(context.nativeInputId, [{ type: 'text', text: 'request' }]);
      },
      onRefused: (_row, refusal) => {
        refused.push(refusal);
      },
      onUncertain: (_row, reason) => {
        uncertain.push(reason);
      },
    },
  });
  cleanup.push(() => runtime.stop());
  runtime.accept({
    id: 'input-1',
    kind: 'owner_message',
    principalId: 'owner',
    channelKey: 'channel',
    occurredAt: Date.now(),
    payload: { text: 'request' },
  });
  return {
    runtime,
    refused,
    uncertain,
    read: () => runtime.mailbox!.readInput('input-1', 'owner'),
  };
}

describe('a refused Claude turn behind the runtime', () => {
  it('delivers the same mailbox input after the pause', async () => {
    const replies = [SIGNED_OUT, [answeredResult('fixture answer')]];
    const h = await boot(() => replies.shift()!);
    await h.runtime.drainOnce();
    expect(h.refused).toMatchObject([{ reason: 'sign_in' }]);
    expect(h.uncertain).toEqual([]);
    expect(h.read()).toMatchObject({ status: 'pending', attempts: 0 });
    // Paused: nothing is claimed.
    await h.runtime.drainOnce();
    expect(replies).toHaveLength(1);
    const now = vi.spyOn(Date, 'now').mockReturnValue(h.refused[0]!.until + 1);
    try {
      await h.runtime.drainOnce();
    } finally {
      now.mockRestore();
    }
    expect(replies).toHaveLength(0);
    expect(h.read()?.status).toBe('acked');
    expect(h.runtime.refusal()).toBeNull();
  });

  it('parks the input as uncertain when a tool ran before the refusal', async () => {
    const h = await boot(() => [
      toolUse('call-1', 'Read'),
      toolResult('call-1', 'text'),
      ...SIGNED_OUT,
    ]);
    await h.runtime.drainOnce();
    expect(h.refused).toEqual([]);
    expect(h.uncertain).toHaveLength(1);
    expect(h.read()?.nativeDelivery?.state).toBe('uncertain');
  });
});
