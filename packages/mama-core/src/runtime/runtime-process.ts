import { EventEmitter } from 'events';
import { CodexAppServerProcess } from './drivers/codex-app-server-process.js';
import type { SubagentBridge, SubagentBridgeRequest } from './subagent-bridge.js';
import type { SubagentEvent } from './drivers/codex-app-server-process.js';

export type { SubagentBridge, SubagentBridgeRequest } from './subagent-bridge.js';
export type { SubagentEvent } from './drivers/codex-app-server-process.js';
import type {
  PromptCallbacks as ClaudePromptCallbacks,
  PromptResult as ClaudePromptResult,
} from './drivers/types.js';
import type {
  IModelRunner,
  RunnerMetrics,
  PromptOptions,
  SessionPolicyStatus,
  NativeInputReceipt,
} from './drivers/types.js';
import {
  createCodexAuxiliaryToolBridge,
  type CodexAuxiliaryToolPolicy,
} from './drivers/codex-auxiliary-tools.js';
import type { BackendLimitsListener } from './backend-limits.js';

export interface AgentRuntimeProcess {
  sendMessage(content: string, callbacks?: ClaudePromptCallbacks): Promise<ClaudePromptResult>;
  isReady(): boolean;
  stop(): void | Promise<void>;
  getSessionId?(): string;
  on(event: 'idle' | 'close' | 'error', listener: (...args: unknown[]) => void): this;
}

export interface CodexRuntimeProcessOptions {
  defaultSessionKey?: string;
  model?: string;
  systemPrompt?: string;
  cwd?: string;
  sandbox?: 'read-only' | 'workspace-write' | 'danger-full-access';
  requestTimeout?: number;
  /** The longest one turn may run in all, in ms (absent = no limit). */
  requestMaxMs?: number;
  codexHome?: string;
  isolatedHome?: string;
  registryRoot?: string;
  mcpConfigPath?: string;
  command?: string;
  /** Where this consumer's Codex CLI keeps its credential. The driver copies, never finds. */
  authSourcePath?: string;
  /** Managed Codex `model_reasoning_effort`; unset means the built-in default. */
  effort?: string;
  /** Enable the managed workspace shell; disabled unless the consumer opts in. */
  shellTool?: boolean;
  /** Enable live web search; disabled unless the consumer opts in. */
  webSearch?: boolean;
  /** Enable Codex apps (the account's connectors); off unless the consumer opts in. */
  apps?: boolean;
  /** Explicit shell environment overrides supplied by the consumer. */
  shellEnvironment?: Record<string, string>;
  /** Complete backend environment; omitted retains normal process inheritance. */
  processEnv?: NodeJS.ProcessEnv;
  /** Absolute credential paths the native command sandbox must not read. */
  deniedReadPaths?: string[];
  allowLoginShell?: boolean;
  auxiliaryToolPolicy?: CodexAuxiliaryToolPolicy;
  /**
   * Root the driver keeps its files under. The caller names it: a runtime process
   * does not know which product it is running inside.
   */
  hostRootDir: string;
  /**
   * Host factory for a child-scoped authority (own model run, own envelope, own bridge).
   * Forwarded verbatim: a Codex-native child outlives the parent turn and must never
   * inherit the parent's expiring grant.
   */
  createSubagentBridge?: (info: SubagentBridgeRequest) => Promise<SubagentBridge | null>;
  /** The login's usage limit, each time the app-server reports it. */
  onBackendLimits?: BackendLimitsListener;
  /** See CodexAppServerProcessOptions.threadInputTokenCap. */
  threadInputTokenCap?: number;
  /** See CodexAppServerProcessOptions.threadIdleMs. */
  threadIdleMs?: number;
}

/**
 * Session-persistent Codex wrapper with the same minimal contract used by
 * multi-agent runtime (sendMessage/isReady/stop + idle events).
 *
 * Implements both AgentRuntimeProcess (multi-agent) and IModelRunner (agent-loop).
 * Uses one Codex app-server connection and multiplexes durable threads by
 * session key. Different sessions may run concurrently; turns for the same
 * session are serialized by CodexAppServerProcess.
 */
export class CodexRuntimeProcess extends EventEmitter implements AgentRuntimeProcess, IModelRunner {
  readonly backendType = 'codex' as const;

  /** codex app-server spawns native subagents and reports the spawn via onSubagentStart. */
  readonly supportsNativeSubagents = true;

  private readonly options: CodexRuntimeProcessOptions;
  private readonly appServer: CodexAppServerProcess;
  private readonly auxiliaryToolBridge;
  private defaultSessionKey: string;
  private systemPrompt: string;
  private stopped = false;
  private activeRequests = 0;
  private subagentCompletionAcceptance: ((event: SubagentEvent) => void) | null = null;
  private subagentCompletionAcceptanceRequired = false;

  // ─── Metrics tracking ───
  private _requestCount = 0;
  private _failureCount = 0;
  private _totalLatencyMs = 0;
  private _lastRequestAt: number | null = null;

  constructor(options: CodexRuntimeProcessOptions) {
    super();
    this.options = { ...options };
    this.defaultSessionKey = options.defaultSessionKey ?? 'default';
    this.systemPrompt = options.systemPrompt ?? '';
    this.appServer = new CodexAppServerProcess({
      hostRootDir: options.hostRootDir,
      sessionKey: this.defaultSessionKey,
      model: options.model ?? 'gpt-5.4',
      systemPrompt: this.systemPrompt,
      cwd: options.cwd ?? process.cwd(),
      sandbox: options.sandbox ?? 'workspace-write',
      command: options.command,
      requestTimeout: options.requestTimeout,
      ...(options.requestMaxMs === undefined ? {} : { requestMaxMs: options.requestMaxMs }),
      codexHome: options.codexHome,
      isolatedHome: options.isolatedHome,
      registryRoot: options.registryRoot,
      mcpConfigPath: options.mcpConfigPath,
      authSourcePath: options.authSourcePath,
      effort: options.effort,
      shellTool: options.shellTool,
      webSearch: options.webSearch,
      apps: options.apps,
      shellEnvironment: options.shellEnvironment,
      processEnv: options.processEnv,
      deniedReadPaths: options.deniedReadPaths,
      allowLoginShell: options.allowLoginShell,
      onBackendLimits: options.onBackendLimits,
      ...(options.threadInputTokenCap === undefined
        ? {}
        : { threadInputTokenCap: options.threadInputTokenCap }),
      ...(options.threadIdleMs === undefined ? {} : { threadIdleMs: options.threadIdleMs }),
      // A completed child is accepted by the consumer's durable intake before the
      // driver forgets it. Started events remain observational.
      onSubagentEvent: (event: SubagentEvent) => {
        if (event.kind === 'completed') {
          if (this.subagentCompletionAcceptanceRequired && !this.subagentCompletionAcceptance) {
            throw new Error('Subagent completion acceptance is detached');
          }
          this.subagentCompletionAcceptance?.(event);
        }
        try {
          this.emit('subagent', event);
        } catch (error) {
          console.warn(
            `[CodexRuntimeProcess] subagent observer failed: ${error instanceof Error ? error.message : String(error)}`
          );
        }
      },
      createSubagentBridge: options.createSubagentBridge,
    });
    this.auxiliaryToolBridge = options.auxiliaryToolPolicy
      ? createCodexAuxiliaryToolBridge({
          ...options.auxiliaryToolPolicy,
          executeCommand: (command, cwd, roots, signal) =>
            this.appServer.executeSandboxedCommand(command, cwd, roots, signal),
        })
      : undefined;
  }

  /** Synchronous durable acceptance of child completion, before driver cleanup. */
  registerSubagentCompletionAcceptance(accept: (event: SubagentEvent) => void): () => void {
    if (this.subagentCompletionAcceptance) {
      throw new Error('Subagent completion acceptance is already registered');
    }
    this.subagentCompletionAcceptanceRequired = true;
    this.subagentCompletionAcceptance = accept;
    return () => {
      if (this.subagentCompletionAcceptance === accept) this.subagentCompletionAcceptance = null;
    };
  }

  // ─── IModelRunner.prompt() ─────────────────────────────────────────────

  async prompt(
    content: string,
    callbacks?: ClaudePromptCallbacks,
    options?: PromptOptions
  ): Promise<ClaudePromptResult> {
    return this.execute(content, callbacks, options);
  }

  steer(
    content: string,
    target: NativeInputReceipt,
    options?: Pick<PromptOptions, 'sessionKey' | 'sessionId'> & { beforeSend?: () => void }
  ): Promise<NativeInputReceipt> {
    return this.appServer.steer(
      content,
      target,
      options?.sessionKey ?? options?.sessionId ?? this.defaultSessionKey,
      options?.beforeSend
    );
  }

  getSessionPolicyStatus(options: PromptOptions): SessionPolicyStatus {
    return this.appServer.getSessionPolicyStatus({
      sessionKey: options.sessionKey ?? options.sessionId ?? this.defaultSessionKey,
      model: options.model ?? this.options.model,
      systemPrompt: options.systemPrompt ?? this.systemPrompt,
      requestTimeout: options.requestTimeout ?? this.options.requestTimeout,
      policyFingerprint: options.sessionPolicyFingerprint,
      restrictedReadRoots: options.restrictedReadRoots,
      cwd: options.cwd,
      resumeSession: options.resumeSession,
      hostToolBridge: options.hostToolBridge ?? this.auxiliaryToolBridge,
    });
  }

  resetSession(sessionId?: string, sessionKey?: string): Promise<void> {
    return this.appServer.reset(sessionKey ?? sessionId ?? this.defaultSessionKey);
  }

  async interrupt(_sessionId: string | undefined, sessionKey: string): Promise<boolean> {
    return this.appServer.interrupt(sessionKey);
  }

  // ─── AgentRuntimeProcess.sendMessage() ─────────────────────────────────

  async sendMessage(
    content: string,
    callbacks?: ClaudePromptCallbacks
  ): Promise<ClaudePromptResult> {
    return this.execute(content, callbacks);
  }

  private async execute(
    content: string,
    callbacks?: ClaudePromptCallbacks,
    promptOptions?: PromptOptions
  ): Promise<ClaudePromptResult> {
    if (this.stopped) {
      throw this.notifyError(new Error('Process is dead'), callbacks);
    }

    this.activeRequests++;
    const startTime = Date.now();
    this._requestCount++;
    this._lastRequestAt = startTime;

    try {
      const normalized = await this.appServer.prompt(content, callbacks, {
        nativeInputId: promptOptions?.nativeInputId,
        sessionKey: promptOptions?.sessionKey ?? promptOptions?.sessionId ?? this.defaultSessionKey,
        model: promptOptions?.model ?? this.options.model,
        systemPrompt: promptOptions?.systemPrompt ?? this.systemPrompt,
        requestTimeout: promptOptions?.requestTimeout ?? this.options.requestTimeout,
        policyFingerprint: promptOptions?.sessionPolicyFingerprint,
        restrictedReadRoots: promptOptions?.restrictedReadRoots,
        cwd: promptOptions?.cwd,
        resumeSession: promptOptions?.resumeSession,
        hostToolBridge: promptOptions?.hostToolBridge ?? this.auxiliaryToolBridge,
        resumeInstructions: promptOptions?.resumeInstructions,
        preparePrompt: promptOptions?.preparePrompt,
        promptTelemetry: promptOptions?.promptTelemetry,
      });

      this._totalLatencyMs += Date.now() - startTime;
      callbacks?.onFinal?.({ content: normalized.response, toolUseBlocks: [] });
      return normalized;
    } catch (err) {
      this._failureCount++;
      this._totalLatencyMs += Date.now() - startTime;
      throw this.notifyError(err, callbacks);
    } finally {
      this.activeRequests--;
      if (!this.stopped && this.activeRequests === 0) {
        this.emit('idle');
      }
    }
  }

  private notifyError(error: unknown, callbacks?: ClaudePromptCallbacks): Error {
    const normalized = error instanceof Error ? error : new Error(String(error));
    try {
      callbacks?.onError?.(normalized);
    } catch {
      // Consumer callback failures must not replace the model failure.
    }
    return normalized;
  }

  // ─── IModelRunner session management ───────────────────────────────────

  setSessionId(id: string): void {
    this.defaultSessionKey = id;
  }

  setSystemPrompt(prompt: string): void {
    this.systemPrompt = prompt;
  }

  // ─── IModelRunner health & metrics ─────────────────────────────────────

  isReady(): boolean {
    return !this.stopped;
  }

  isHealthy(): boolean {
    return !this.stopped;
  }

  getMetrics(): RunnerMetrics {
    return {
      requestCount: this._requestCount,
      failureCount: this._failureCount,
      avgLatencyMs:
        this._requestCount > 0 ? Math.round(this._totalLatencyMs / this._requestCount) : 0,
      lastRequestAt: this._lastRequestAt,
    };
  }

  async stop(): Promise<void> {
    this.stopped = true;
    await this.appServer.stop();
    this.emit('close', 0);
  }

  getSessionId(): string {
    return this.appServer.getThreadId(this.defaultSessionKey) ?? '';
  }
}
