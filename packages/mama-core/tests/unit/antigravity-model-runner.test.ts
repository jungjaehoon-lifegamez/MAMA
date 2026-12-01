import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  connectAntigravityAcp,
  type AntigravityAcpOptions,
} from '../../src/runtime/drivers/antigravity-acp-client.js';
import { AntigravityModelRunner } from '../../src/runtime/drivers/antigravity-model-runner.js';

vi.mock('../../src/runtime/drivers/antigravity-acp-client.js', () => ({
  connectAntigravityAcp: vi.fn(),
}));

type Params = Record<string, unknown>;
const capabilities = {
  protocolVersion: 1,
  agentCapabilities: {
    loadSession: true,
    _meta: { antigravity: { systemPrompt: { append: true } } },
  },
};
let cwd: string;
let serial: number;
let handles: AntigravityModelRunner[] = [];
type Respond = (params: Params, options: AntigravityAcpOptions, id?: string) => Promise<unknown>;
let respond: Respond;
const sessionParams: Params[] = [];
const cancels: string[] = [];

function runner(sessionMode?: 'default' | 'accept-edits', effort?: string) {
  const value = new AntigravityModelRunner({
    command: 'agy',
    workspaceDir: cwd,
    registryDir: join(cwd, 'registry'),
    processEnv: {},
    mcpServers: [],
    systemPrompt: 'system',
    model: 'chosen',
    sessionMode,
    effort,
  });
  handles.push(value);
  return value;
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'acp-runner-'));
  serial = 0;
  sessionParams.length = 0;
  cancels.length = 0;
  respond = async () => ({ stopReason: 'end_turn' });
  vi.mocked(connectAntigravityAcp).mockImplementation((options) => ({
    async request(method, params, id) {
      if (method === 'initialize') return capabilities;
      if (method === 'session/prompt') return respond(params, options, id);
      sessionParams.push({ method, ...params });
      if (method === 'session/load') {
        options.onUpdate({
          sessionId: params.sessionId,
          update: {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: 'historical' },
          },
        });
        options.onUpdate({
          sessionId: params.sessionId,
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: 'past',
            name: 'past_tool',
            status: 'completed',
          },
        });
        return {};
      }
      if (method === 'session/new') return { sessionId: 'thread-' + ++serial };
      if (method === 'session/set_config_option')
        return { configOptions: [{ id: 'thought_level', currentValue: 'medium' }] };
      if (method === 'session/set_model' || method === 'session/set_mode') return {};
      throw new Error('Unexpected request ' + method);
    },
    cancel(id) {
      cancels.push(id);
    },
    async stop() {},
  }));
});
afterEach(async () => {
  await Promise.all(handles.map((handle) => handle.stop()));
  handles = [];
  rmSync(cwd, { recursive: true, force: true });
  vi.clearAllMocks();
});

describe('Antigravity ACP model runner', () => {
  it('rejects an unconfirmed thinking level before sending the prompt', async () => {
    const onInputDispatch = vi.fn();
    await expect(runner(undefined, 'high').prompt('work', { onInputDispatch })).rejects.toThrow(
      'thinking level'
    );
    expect(onInputDispatch).not.toHaveBeenCalled();
  });

  it('refuses an unenforceable token budget before dispatch', async () => {
    const onInputDispatch = vi.fn();
    await expect(
      runner().prompt('bounded', { onInputDispatch }, { runTokenBudget: 1 })
    ).rejects.toThrow('token budget');
    expect(onInputDispatch).not.toHaveBeenCalled();
  });

  it('keeps one invocation when ACP supplies its arguments after the pending call', async () => {
    const onToolUse = vi.fn();
    const onToolInputUpdate = vi.fn();
    const onToolComplete = vi.fn();
    const input = { CommandLine: 'pwd' };
    respond = async ({ sessionId }, client) => {
      const update = (fields: Params) =>
        client.onUpdate({
          sessionId,
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'tool-1', ...fields },
        });
      update({ sessionUpdate: 'tool_call', name: 'run_command', status: 'pending' });
      expect(onToolUse).toHaveBeenCalledTimes(1);
      update({ status: 'in_progress', rawInput: input });
      update({ rawInput: { ...input } });
      update({ status: 'completed', rawInput: null, rawOutput: 'done' });
      update({ status: 'completed', rawInput: { CommandLine: 'too late' } });
      return { stopReason: 'end_turn' };
    };
    const result = await runner().prompt('fixture', {
      onToolUse,
      onToolInputUpdate,
      onToolComplete,
    });
    expect(onToolUse.mock.calls).toEqual([['run_command', { nativeToolUseId: 'tool-1' }]]);
    expect(onToolInputUpdate.mock.calls).toEqual([
      ['run_command', { ...input, nativeToolUseId: 'tool-1' }],
    ]);
    expect(onToolComplete.mock.calls).toEqual([['run_command', 'tool-1', false]]);
    expect(result.completedToolExchanges).toHaveLength(1);
    expect(result.completedToolExchanges![0].toolUse.input).toEqual(input);
  });

  it('binds the caller ID before write; only the final RPC acknowledges this turn', async () => {
    const value = runner();
    const events: string[] = [];
    respond = async ({ sessionId }, opts, id) => {
      events.push('request:' + id);
      const update = (value: Params) => opts.onUpdate({ sessionId, update: value });
      update({
        sessionUpdate: 'tool_call',
        toolCallId: 'tool-1',
        name: 'fixture',
        rawInput: { key: 'item' },
        status: 'in_progress',
      });
      update({
        sessionUpdate: 'tool_call_update',
        toolCallId: 'tool-1',
        status: 'completed',
        rawOutput: 'synthetic',
      });
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'answer' } });
      return { stopReason: 'end_turn', usage: { inputTokens: 5, outputTokens: 2 } };
    };
    const result = await value.prompt(
      'text',
      {
        onInputDispatch: (d) => events.push('dispatch:' + d.inputId),
        onAccepted: (d) => {
          expect(d).toEqual({
            backend: 'antigravity',
            sessionId: 'thread-1',
            inputId: 'uuid',
            acknowledgement: 'prompt_response',
          });
          events.push('ack');
        },
        onToolUse: (name, input) => events.push(name + ':' + input.nativeToolUseId),
        onToolComplete: (_name, id) => events.push('done:' + id),
        onDelta: (text) => events.push(text),
        onFinal: () => events.push('final'),
      },
      { nativeInputId: 'uuid', sessionKey: 'route' }
    );
    expect(events).toEqual([
      'dispatch:uuid',
      'request:uuid',
      'fixture:tool-1',
      'done:tool-1',
      'answer',
      'ack',
      'final',
    ]);
    expect(result).toMatchObject({
      response: 'answer',
      usage: { input_tokens: 5, output_tokens: 2 },
      completedToolExchanges: [
        { toolUse: { id: 'tool-1' }, toolResult: { content: 'synthetic', is_error: false } },
      ],
    });
    expect(sessionParams).toEqual([
      {
        method: 'session/new',
        cwd,
        mcpServers: [],
        _meta: { antigravity: { systemPrompt: { append: 'system' } } },
      },
      { method: 'session/set_model', sessionId: 'thread-1', modelId: 'chosen' },
    ]);
  });

  it('loads the durable route after restart, excludes replayed effects, and rotates exactly one route', async () => {
    const first = runner();
    const original = await first.prompt('one', {}, { sessionKey: 'a', sessionId: 'temporary-a' });
    await first.prompt('two', {}, { sessionKey: 'b' });
    await first.stop();
    const next = runner();
    const prepare = vi.fn(async () => 'new input');
    const onToolUse = vi.fn();
    const resumed = await next.prompt(
      '',
      { onToolUse },
      {
        preparePrompt: prepare,
        sessionKey: 'a',
        sessionId: 'temporary-b',
        resumeInstructions: async () => 'restored',
      }
    );
    expect(resumed.session_id).toBe(original.session_id);
    expect(resumed.response).toBe('');
    expect(onToolUse).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledWith({ sessionId: original.session_id, isNewSession: false });
    expect(sessionParams.find((v) => v.method === 'session/load')).toMatchObject({
      _meta: { antigravity: { systemPrompt: { append: 'restored' } } },
    });
    expect(next.getSessionPolicyStatus({ sessionKey: 'a', systemPrompt: 'policy change' })).toBe(
      'mismatch'
    );
    await next.resetSession(undefined, 'a');
    expect(next.getSessionPolicyStatus({ sessionKey: 'a' })).toBe('missing');
    expect(next.getSessionPolicyStatus({ sessionKey: 'b' })).toBe('compatible');
  });

  it('sets the granted permission mode on each native process and rotates changed policies', async () => {
    const first = runner('accept-edits');
    await first.prompt('new');
    await first.stop();
    const resumed = runner('accept-edits');
    await resumed.prompt('continued');
    expect(sessionParams.filter((v) => v.method === 'session/set_mode')).toEqual([
      { method: 'session/set_mode', sessionId: 'thread-1', modeId: 'accept-edits' },
      { method: 'session/set_mode', sessionId: 'thread-1', modeId: 'accept-edits' },
    ]);
    expect(runner('default').getSessionPolicyStatus({})).toBe('mismatch');
  });

  it('does not dispatch if host journaling fails and does not replay a lost RPC', async () => {
    const value = runner();
    const sent = vi.fn(async () => ({ stopReason: 'end_turn' }));
    respond = sent;
    await expect(
      value.prompt('', {
        onInputDispatch() {
          throw new Error('journal unavailable');
        },
      })
    ).rejects.toThrow('journal unavailable');
    expect(sent).not.toHaveBeenCalled();
    expect(value.getSessionPolicyStatus({})).toBe('missing');
    const onAccepted = vi.fn();
    const onToolComplete = vi.fn();
    respond = vi.fn(async ({ sessionId }, connection) => {
      connection.onUpdate({
        sessionId,
        update: {
          sessionUpdate: 'tool_call',
          name: 'held',
          toolCallId: 'id',
          status: 'in_progress',
        },
      });
      throw new Error('transport lost');
    });
    await expect(
      value.prompt('', { onAccepted, onToolComplete }, { nativeInputId: 'stable' })
    ).rejects.toMatchObject({ code: 'NATIVE_INPUT_UNCERTAIN', target: { inputId: 'stable' } });
    expect(respond).toHaveBeenCalledTimes(1);
    expect(onAccepted).not.toHaveBeenCalled();
    expect(onToolComplete).toHaveBeenCalledWith('held', 'id', false, 'unknown');
    expect(value.getMetrics()).toMatchObject({ requestCount: 2, failureCount: 2 });
  });

  it('waits for the first request before dispatching another, and cancels only the exact route', async () => {
    const value = runner();
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started!: () => void;
    const inFlight = new Promise<void>((resolve) => {
      started = resolve;
    });
    let calls = 0;
    respond = async () => {
      if (++calls === 1) {
        started();
        await wait;
        return { stopReason: 'cancelled' };
      }
      return { stopReason: 'end_turn' };
    };
    const accepted = vi.fn();
    const first = value.prompt('a', { onAccepted: accepted }, { sessionKey: 'a' });
    const rejected = expect(first).rejects.toMatchObject({ code: 'NATIVE_TURN_STOPPED' });
    await inFlight;
    const second = value.prompt('b', {}, { sessionKey: 'a' });
    expect(await value.interrupt(undefined, 'b')).toBe(false);
    expect(await value.interrupt(undefined, 'a')).toBe(true);
    expect(cancels).toEqual(['thread-1']);
    expect(calls).toBe(1);
    release();
    await rejected;
    await expect(second).resolves.toMatchObject({ session_id: 'thread-1' });
    expect(accepted).not.toHaveBeenCalled();
    expect(value.getMetrics()).toMatchObject({ requestCount: 2, failureCount: 1 });
  });
});
