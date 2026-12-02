import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn, type ChildProcess } from 'node:child_process';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connectAntigravityAcp } from '../../src/runtime/drivers/antigravity-acp-client.js';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));

const stdout = new PassThrough();
let client: ReturnType<typeof connectAntigravityAcp>;
function receive(msg: Record<string, unknown>) {
  stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
}
function update(sessionId: string) {
  receive({
    method: 'session/update',
    params: { sessionId, update: { sessionUpdate: 'agent_message_chunk' } },
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout,
    kill() {
      this.emit('close', 0);
      return true;
    },
  });
  vi.mocked(spawn).mockReturnValue(child as unknown as ChildProcess);
  client = connectAntigravityAcp({
    command: 'fixture',
    settingsPath: '/fixture/control/settings.json',
    cwd: '/',
    env: {},
    requestTimeoutMs: 100,
    requestMaxMs: 300,
    onUpdate() {},
    choosePermission() {
      return undefined;
    },
  });
});
afterEach(async () => {
  await client.stop();
  stdout.removeAllListeners();
  vi.useRealTimers();
});

it('passes the managed settings path to agy before its acp subcommand', () => {
  expect(vi.mocked(spawn).mock.lastCall?.[1]?.slice(0, 3)).toEqual([
    '--settings',
    '/fixture/control/settings.json',
    'acp',
  ]);
});

it('refreshes the idle timer on this session’s activity without extending the hard timeout', async () => {
  const turn = client.request('session/prompt', { sessionId: 'active' }, 'input');
  const rejected = expect(turn).rejects.toThrow('exceeded 300 ms');
  for (let i = 0; i < 3; i++) {
    await vi.advanceTimersByTimeAsync(85);
    update('active');
  }
  await vi.advanceTimersByTimeAsync(45);
  await rejected;
});

it('expires an idle prompt even while updates arrive for another session', async () => {
  const turn = client.request('session/prompt', { sessionId: 'active' }, 'input');
  const rejected = expect(turn).rejects.toThrow('ACP timeout: session/prompt');
  await vi.advanceTimersByTimeAsync(85);
  update('other');
  await vi.advanceTimersByTimeAsync(15);
  await rejected;
});
