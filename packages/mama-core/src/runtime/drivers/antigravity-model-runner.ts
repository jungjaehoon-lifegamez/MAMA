import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { connectAntigravityAcp } from './antigravity-acp-client.js';
import {
  CodexThreadRegistry,
  fingerprintText,
  type CodexThreadRecordInput,
} from './codex-thread-registry.js';
import {
  NativeInputUncertainError,
  NativeSessionUnavailableError,
  NativeTurnStoppedError,
  type CompletedToolExchange,
  type IModelRunner,
  type NativeInputDispatch,
  type PromptCallbacks,
  type PromptOptions,
  type PromptResult,
  type SessionPolicyStatus,
  type ToolUseBlock,
} from './types.js';

type JsonObject = Record<string, unknown>;
function object(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

export interface AntigravityRunnerOptions {
  command: string;
  workspaceDir: string;
  registryDir: string;
  processEnv: NodeJS.ProcessEnv;
  mcpServers: {
    name: string;
    command: string;
    args: string[];
    env: { name: string; value: string }[];
  }[];
  choosePermission?: (params: JsonObject) => string | undefined;
  model?: string;
  systemPrompt?: string;
  requestTimeoutMs?: number;
  requestMaxMs?: number;
  agent?: string;
  settingsPath?: string;
  /** Consumer fingerprint of the effective native policy, including the named agent's tool grants. */
  launchPolicyFingerprint?: string;
  effort?: string;
  sessionMode?: 'default' | 'accept-edits' | 'plan';
  appDataDir?: string;
  geminiDir?: string;
}

/** Only session/prompt updates belong to this attempt. session/load also streams old tool calls. */
class TurnStream {
  text = '';
  readonly exchanges: CompletedToolExchange[] = [];
  private readonly open = new Map<string, ToolUseBlock>();
  private readonly finished = new Set<string>();
  constructor(private readonly callbacks: PromptCallbacks) {}

  update(event: JsonObject) {
    if (event.sessionUpdate === 'agent_message_chunk') {
      const content = object(event.content);
      if (content?.type === 'text' && typeof content.text === 'string') {
        this.text += content.text;
        this.callbacks.onDelta?.(content.text);
      }
      return;
    }
    if (event.sessionUpdate !== 'tool_call' && event.sessionUpdate !== 'tool_call_update') return;
    const id = event.toolCallId;
    if (typeof id !== 'string' || !id) throw new Error('ACP tool update lacks toolCallId');
    if (this.finished.has(id)) return;
    const input = object(event.rawInput);
    let tool = this.open.get(id);
    if (!tool) {
      if (typeof event.name !== 'string' || !event.name)
        throw new Error('ACP tool call lacks name');
      tool = { type: 'tool_use', id, name: event.name, input: input ?? {} };
      this.open.set(id, tool);
      this.callbacks.onToolUse?.(tool.name, { ...tool.input, nativeToolUseId: id });
    } else if (input && !isDeepStrictEqual(input, tool.input)) {
      // A provided rawInput replaces that field. Omitted or null rawInput leaves it unchanged.
      tool.input = input;
      this.callbacks.onToolInputUpdate?.(tool.name, { ...input, nativeToolUseId: id });
    }
    if (event.status !== 'completed' && event.status !== 'failed') return;
    const output = event.rawOutput;
    const content =
      typeof output === 'string'
        ? output
        : output !== undefined || event.content !== undefined
          ? JSON.stringify(output ?? event.content)
          : '';
    const failed = event.status === 'failed';
    this.open.delete(id);
    this.finished.add(id);
    this.exchanges.push({
      toolUse: tool,
      toolResult: { type: 'tool_result', tool_use_id: id, content, is_error: failed },
    });
    this.callbacks.onToolComplete?.(tool.name, id, failed);
  }

  closeUnfinished() {
    for (const [id, tool] of this.open) {
      this.open.delete(id);
      this.callbacks.onToolComplete?.(tool.name, id, false, 'unknown');
    }
  }
}

function promptUsage(value: unknown): PromptResult['usage'] {
  const native = object(value);
  const usage: PromptResult['usage'] = {};
  for (const [source, target] of [
    ['inputTokens', 'input_tokens'],
    ['outputTokens', 'output_tokens'],
    ['cachedReadTokens', 'cache_read_input_tokens'],
    ['cachedWriteTokens', 'cache_creation_input_tokens'],
  ] as const) {
    const count = native?.[source];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0)
      usage[target] = count;
  }
  return usage;
}

type Connection = ReturnType<typeof connectAntigravityAcp>;
async function openSession(
  client: Connection,
  config: AntigravityRunnerOptions,
  cwd: string,
  model: string,
  instructions: string,
  existingId?: string
): Promise<string> {
  const hello = object(
    await client.request('initialize', { protocolVersion: 1, clientCapabilities: {} })
  );
  if (hello?.protocolVersion !== 1) throw new Error('Unsupported Antigravity ACP protocol');
  const capabilities = object(hello.agentCapabilities);
  const support = object(object(object(capabilities?._meta)?.antigravity)?.systemPrompt);
  if (instructions && support?.append !== true)
    throw new Error('Antigravity ACP did not advertise native system instructions');
  const sessionParams = {
    cwd,
    mcpServers: config.mcpServers,
    ...(instructions ? { _meta: { antigravity: { systemPrompt: { append: instructions } } } } : {}),
  };
  let state: JsonObject | undefined;
  if (existingId) {
    if (capabilities?.loadSession !== true)
      throw new Error('Antigravity ACP cannot load durable sessions');
    try {
      state = object(
        await client.request('session/load', { ...sessionParams, sessionId: existingId })
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'Session not found: ' + existingId) {
        throw new NativeSessionUnavailableError(error.message, { cause: error });
      }
      throw error;
    }
  } else state = object(await client.request('session/new', sessionParams));
  const sessionId = existingId ?? state?.sessionId;
  if (typeof sessionId !== 'string' || !sessionId) throw new Error('ACP session lacks native ID');
  if (model && object(state?.models)?.currentModelId !== model) {
    await client.request('session/set_model', { sessionId, modelId: model });
  }
  if (config.effort) {
    const updated = object(
      await client.request('session/set_config_option', {
        sessionId,
        configId: 'thought_level',
        value: config.effort,
      })
    );
    if (
      !Array.isArray(updated?.configOptions) ||
      !updated.configOptions.some(
        (item) =>
          object(item)?.id === 'thought_level' && object(item)?.currentValue === config.effort
      )
    )
      throw new Error('Antigravity did not apply the requested thinking level: ' + config.effort);
  }
  if (config.sessionMode && object(state?.modes)?.currentModeId !== config.sessionMode) {
    await client.request('session/set_mode', { sessionId, modeId: config.sessionMode });
  }
  return sessionId;
}

interface ActiveRequest {
  client: Connection;
  sessionId?: string;
  stopping: boolean;
  cancelTimer?: NodeJS.Timeout;
}

/** The provider persists its conversation. A fresh process for each request binds the route's
 * current MCP credentials and prevents replayed updates from reaching another request. */
export class AntigravityModelRunner implements IModelRunner {
  readonly backendType = 'antigravity' as const;
  // agy 1.5.20 reports invoke_subagent's toolCallId, but the spawn response and subsequent
  // updates omit the child's native ID. Assistant prose cannot bind a child to this attempt.
  readonly supportsNativeSubagents = false;
  private readonly registry: CodexThreadRegistry;
  private readonly active = new Map<string, ActiveRequest>();
  private readonly queue = new Map<string, Promise<void>>();
  private defaultKey = 'default';
  private systemPrompt: string;
  private stopped = false;
  private count = 0;
  private failures = 0;
  private elapsed = 0;
  private settled = 0;
  private lastRequestAt: number | null = null;

  constructor(private readonly config: AntigravityRunnerOptions) {
    this.registry = new CodexThreadRegistry({ rootDir: config.registryDir });
    this.systemPrompt = config.systemPrompt ?? '';
  }

  private policy(options: PromptOptions): Omit<CodexThreadRecordInput, 'threadId'> {
    return {
      sessionKey: options.sessionKey ?? options.sessionId ?? this.defaultKey,
      model: options.model ?? this.config.model ?? '',
      cwd: resolve(options.cwd ?? this.config.workspaceDir),
      systemPromptFingerprint:
        options.sessionPolicyFingerprint ??
        fingerprintText(options.systemPrompt ?? this.systemPrompt),
      mcpConfigFingerprint: fingerprintText(
        JSON.stringify([
          this.config.mcpServers,
          this.config.agent,
          this.config.settingsPath,
          this.config.launchPolicyFingerprint,
          this.config.sessionMode,
          this.config.effort,
          this.config.appDataDir,
          this.config.geminiDir,
        ])
      ),
    };
  }

  getSessionPolicyStatus(options: PromptOptions): SessionPolicyStatus {
    const policy = this.policy(options);
    const prior = this.registry.load(policy.sessionKey);
    if (!prior) return 'missing';
    return prior.model === policy.model &&
      prior.cwd === policy.cwd &&
      prior.systemPromptFingerprint === policy.systemPromptFingerprint &&
      prior.mcpConfigFingerprint === policy.mcpConfigFingerprint
      ? 'compatible'
      : 'mismatch';
  }

  private serialize<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const result = (this.queue.get(key) ?? Promise.resolve()).then(fn);
    const tail = result.then(
      () => {},
      () => {}
    );
    this.queue.set(key, tail);
    void tail.then(() => {
      if (this.queue.get(key) === tail) this.queue.delete(key);
    });
    return result;
  }

  prompt(
    content: string,
    callbacks: PromptCallbacks = {},
    options: PromptOptions = {}
  ): Promise<PromptResult> {
    const policy = this.policy(options);
    return this.serialize(policy.sessionKey, async () => {
      const start = Date.now();
      this.lastRequestAt = start;
      this.count++;
      try {
        if (this.stopped) throw new Error('Antigravity runner stopped');
        if ((options.runTokenBudget ?? 0) > 0)
          throw new Error(
            'Antigravity reports token totals at completion and cannot enforce a per-turn token budget'
          );
        if (options.restrictedReadRoots)
          throw new Error('Antigravity ACP does not support per-prompt restricted read roots');
        return await this.run(content, callbacks, options, policy, start);
      } catch (error) {
        this.failures++;
        const failure = error instanceof Error ? error : new Error(String(error));
        callbacks.onError?.(failure);
        throw failure;
      } finally {
        this.settled++;
        this.elapsed += Date.now() - start;
      }
    });
  }

  private async run(
    content: string,
    callbacks: PromptCallbacks,
    options: PromptOptions,
    policy: Omit<CodexThreadRecordInput, 'threadId'>,
    start: number
  ): Promise<PromptResult> {
    const { sessionKey, cwd, model } = policy;
    const signal = options.toolExecutionContext?.signal;
    signal?.throwIfAborted();
    if (options.resumeSession === false) this.registry.remove(sessionKey);
    const prior = this.registry.load(sessionKey);
    if (prior && this.getSessionPolicyStatus(options) === 'mismatch') {
      throw new NativeSessionUnavailableError('Antigravity session policy changed');
    }
    const instructions =
      prior && options.resumeInstructions
        ? await options.resumeInstructions()
        : (options.systemPrompt ?? this.systemPrompt);
    if (this.stopped) throw new Error('Antigravity runner stopped');
    signal?.throwIfAborted();
    const stream = new TurnStream(callbacks);
    let dispatched: NativeInputDispatch | undefined;
    let acceptingUpdates = false;
    const client = connectAntigravityAcp({
      command: this.config.command,
      cwd,
      env: this.config.processEnv,
      agent: this.config.agent,
      settingsPath: this.config.settingsPath,
      appDataDir: this.config.appDataDir,
      geminiDir: this.config.geminiDir,
      requestMaxMs: this.config.requestMaxMs,
      requestTimeoutMs: options.requestTimeout ?? this.config.requestTimeoutMs ?? 120_000,
      onUpdate: ({ sessionId, update }) => {
        const event = object(update);
        if (acceptingUpdates && sessionId === dispatched?.sessionId && event) stream.update(event);
      },
      choosePermission: (params) =>
        acceptingUpdates && params.sessionId === dispatched?.sessionId
          ? this.config.choosePermission?.(params)
          : undefined,
    });
    const active: ActiveRequest = { client, stopping: false };
    this.active.set(sessionKey, active);
    const abort = () => this.cancel(active);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      const sessionId = await openSession(
        client,
        this.config,
        cwd,
        model,
        instructions,
        prior?.threadId
      );
      const text = options.preparePrompt
        ? await options.preparePrompt({ sessionId, isNewSession: !prior })
        : content;
      if (this.stopped || active.stopping) throw new NativeTurnStoppedError();
      signal?.throwIfAborted();
      const inputId = options.nativeInputId ?? randomUUID();
      const target = { backend: this.backendType, sessionId, inputId };
      // Persist the route before the transport write: a crash here may leave a dispatched input.
      if (!prior) this.registry.save({ ...policy, threadId: sessionId });
      try {
        callbacks.onInputDispatch?.(target);
      } catch (error) {
        if (!prior) this.registry.remove(sessionKey);
        throw error;
      }
      if (active.stopping) throw new NativeTurnStoppedError();
      dispatched = target;
      active.sessionId = sessionId;
      acceptingUpdates = true;
      const result = object(
        await client.request(
          'session/prompt',
          { sessionId, prompt: [{ type: 'text', text }] },
          inputId
        )
      );
      acceptingUpdates = false;
      if (result?.stopReason === 'cancelled' || active.stopping) throw new NativeTurnStoppedError();
      if (result?.stopReason !== 'end_turn')
        throw new Error('Antigravity stopped with ' + String(result?.stopReason));
      callbacks.onAccepted?.({ ...target, acknowledgement: 'prompt_response' });
      stream.closeUnfinished();
      callbacks.onFinal?.({ content: stream.text, toolUseBlocks: [] });
      return {
        response: stream.text,
        session_id: sessionId,
        usage: promptUsage(result.usage),
        completedToolExchanges: stream.exchanges,
        duration_ms: Date.now() - start,
      };
    } catch (error) {
      if (active.stopping) throw new NativeTurnStoppedError();
      if (dispatched && !(error instanceof NativeTurnStoppedError)) {
        throw new NativeInputUncertainError(
          'Antigravity input has an uncertain outcome: ' +
            (error instanceof Error ? error.message : String(error)),
          dispatched,
          error
        );
      }
      throw error;
    } finally {
      acceptingUpdates = false;
      clearTimeout(active.cancelTimer);
      signal?.removeEventListener('abort', abort);
      try {
        stream.closeUnfinished();
      } finally {
        try {
          await client.stop();
        } finally {
          this.active.delete(sessionKey);
        }
      }
    }
  }

  private cancel(active: ActiveRequest) {
    if (active.stopping) return;
    active.stopping = true;
    if (active.sessionId) {
      try {
        active.client.cancel(active.sessionId);
        // A wedged ACP worker can ignore the notification. Retire it before admitting another turn.
        active.cancelTimer = setTimeout(() => void active.client.stop(), 3000);
        active.cancelTimer.unref();
        return;
      } catch {
        /* Transport already failed. */
      }
    }
    void active.client.stop();
  }

  async interrupt(_sessionId: string | undefined, sessionKey: string): Promise<boolean> {
    const active = this.active.get(sessionKey);
    if (!active || active.stopping) return false;
    this.cancel(active);
    return true;
  }

  resetSession(sessionId?: string, sessionKey?: string) {
    const key = sessionKey ?? sessionId ?? this.defaultKey;
    return this.serialize(key, async () => {
      this.registry.remove(key);
    });
  }

  setSessionId(id: string) {
    this.defaultKey = id;
  }
  setSystemPrompt(prompt: string) {
    this.systemPrompt = prompt;
  }
  isHealthy() {
    return !this.stopped;
  }
  getMetrics() {
    return {
      requestCount: this.count,
      failureCount: this.failures,
      avgLatencyMs: this.settled ? Math.round(this.elapsed / this.settled) : 0,
      lastRequestAt: this.lastRequestAt,
    };
  }
  async stop() {
    this.stopped = true;
    await Promise.all(
      [...this.active.values()].map(async (active) => {
        this.cancel(active);
        await active.client.stop();
      })
    );
  }
}
