import type { JudgmentAccess } from '@jungjaehoon/mama-core';
import { memberSystemLayers } from './member-system-prompt.js';
import { backendEnvironment, credentialReadPaths, normalizeReadPaths } from './backend-security.js';
import { memberClaudeTmpDir, ensureMemberClaudeTmpDir } from './member-paths.js';
import { assertToolsOwnership, assertToolsReadable } from './tools-paths.js';
import { memberNodeBin } from './member-node.js';
import { findExecutable } from '../cli/launch-files.js';
import { untrustedToolData } from '../utils/untrusted-content.js';
import { webFetchTurnMode, writeWebFetchTurnMode } from './web-fetch-scope.js';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type {
  ActionCall,
  ActionResult,
  NativeToolCaller,
} from '@jungjaehoon/mama-core/action-contracts';
import type { ActionContext } from '@jungjaehoon/mama-core/api/catalog';

import {
  createNativeSessionRunner,
  type NativeModelRunPort,
  type NativeSessionRunner,
  type NativeTurnRequest,
  type NativeTurnResult,
  type NativeSessionHost,
} from '@jungjaehoon/mama-core/runtime/native-turn';
import { CodexRuntimeProcess } from '@jungjaehoon/mama-core/runtime/runtime-process';
import { PersistentCLIAdapter } from '@jungjaehoon/mama-core/runtime/drivers/persistent-cli-adapter';
import { getSessionPool, type SessionPool } from '@jungjaehoon/mama-core/runtime/session-pool';
import type { PromptLayer } from '@jungjaehoon/mama-core/runtime/prompt-layers';
import type {
  BackendType,
  ContentBlock,
  HostExecutionContext,
  HostToolDefinition,
  IModelRunner,
  NativeInputReceipt,
} from '@jungjaehoon/mama-core/runtime/drivers/types';
import type {
  SubagentBridge,
  SubagentBridgeRequest,
} from '@jungjaehoon/mama-core/runtime/runtime-process';
import {
  claudeOwnerAllowedTools,
  claudeOwnerDisallowedTools,
  claudeMemberDisallowedTools,
  projectClaudeNativeTools,
  type ClaudeToolRole,
} from '../agent/claude-native-tool-policy.js';
import { AntigravityModelRunner } from '@jungjaehoon/mama-core/runtime/drivers/antigravity-model-runner';
import {
  prepareAntigravityIsolation,
  writeAntigravityActionServer,
  antigravityActionPermission,
} from './antigravity-isolation.js';
import { ensureMamaMcpConfig, resolveActionServerPath } from '../cli/runtime/action-mcp-config.js';
import {
  ensureClaudeCallerHook,
  type SandboxNetworkProxy,
} from '../cli/runtime/claude-caller-config.js';
import type { RuntimeBackend, RuntimeEffort, RuntimeSandbox } from './config.js';
import type { ActionSurface } from './action-surface.js';
import type { OwnerPolicyProvider, OwnerPolicySnapshot } from './owner-policy.js';
import { recordBackendLimits } from './backend-limits.js';

export const OWNER_RUNTIME_SESSION_KEY = 'owner:runtime';

export interface NativeDriverOptions {
  backend: RuntimeBackend;
  command?: string;
  model: string;
  workspaceDir: string;
  cwd: string;
  runtimeRoot: string;
  sandbox: RuntimeSandbox;
  shellTool?: boolean;
  /** Enable live web search; disabled unless the consumer opts in. */
  webSearch?: boolean;
  /** Codex apps: the common session only (owner decision 2026-11-17). */
  apps?: boolean;
  permissionMode?: 'dontAsk';
  shellEnvironment?: Record<string, string>;
  processEnv: NodeJS.ProcessEnv;
  beforeSpawn?: () => void;
  deniedReadPaths: string[];
  allowLoginShell?: boolean;
  requestTimeout: number;
  requestMaxMs?: number;
  effort: RuntimeEffort;
  codexHome?: string;
  isolatedHome?: string;
  registryRoot?: string;
  authSourcePath?: string;
  pluginDir?: string;
  mcpConfigPath?: string;
  createSubagentBridge: (info: SubagentBridgeRequest) => Promise<SubagentBridge | null>;
}

export interface NativeSessionRequest extends NativeTurnRequest {
  /** Per-turn Claude builtin role; catalog actions remain on the MCP surface. */
  nativeRole?: ClaudeToolRole;
  sourceMessageRef?: string;
  sourceRefs?: readonly string[];
  access?: unknown;
  parentModelRunId?: string | null;
  /** Host-stated inclusive source-time ceiling for the current replay turn. */
  replaySourceEndMs?: number;
}

export interface NativeSessionOptions {
  backend: RuntimeBackend;
  model: string;
  workspaceDir: string;
  runtimeRoot: string;
  actionSurface: ActionSurface;
  toolsRoot?: string;
  principal?: {
    principalId: string;
    agentId: string;
    sessionKey: string;
    systemPrompt: string;
    roles: readonly string[];
    tmpDir?: string;
    scopeFingerprint?: () => string;
    prepareAccess: () => JudgmentAccess;
  };
  claudeConfigDir?: string;
  socketPath?: string;
  credentialPath?: string;
  journalPath?: string;
  deniedReadPaths?: readonly string[];
  ownerSystemPrompt?: string;
  ownerPolicyProvider?: OwnerPolicyProvider;
  effort?: RuntimeEffort;
  /** How long a turn may go without progress, in ms. */
  timeout: number;
  /** The longest one turn may run in all, in ms. */
  maxTurnMs?: number;
  maxTurns: number;
  runTokenBudget?: number;
  codexHome?: string;
  /** A member's Codex home copies the owner's managed credential; the owner signs in to its own. */
  codexAuthSourcePath?: string;
  isolatedHome?: string;
  registryRoot?: string;
  replayKeyFile?: string;
  /** The host's logging proxy for the Claude shell sandbox's network (W35.4). */
  sandboxNetworkProxy?: SandboxNetworkProxy;
  /** Hosts a turn with no person in it may WebFetch (`agent.autonomous_web_fetch`). */
  autonomousWebFetch?: readonly string[];
  pluginDir?: string;
  codexSandbox?: RuntimeSandbox;
  mcpConfigPath?: string;
  mcpServerPath?: string;
  agent?: IModelRunner;
  createAgent?: (options: NativeDriverOptions) => IModelRunner;
  sessionPool?: SessionPool;
  modelRun?: NativeModelRunPort;
  replaySourceEndMs?: () => number | undefined;
}

export interface NativeSession {
  readonly backend: RuntimeBackend;
  readonly sessionKey: string;
  readonly supportsNativeSubagents: boolean;
  hostToolDefinitions(): HostToolDefinition[];
  callAction(call: ActionCall, caller: NativeToolCaller): Promise<ActionResult>;
  resetSession(sessionKey: string): Promise<void>;
  /** Stop the turn running in this session, keeping the session; false when none runs. */
  interrupt(sessionKey: string): Promise<boolean>;
  runTurn(content: ContentBlock[], request?: NativeSessionRequest): Promise<NativeTurnResult>;
  steer(
    content: string,
    target: NativeInputReceipt,
    sessionKey: string
  ): Promise<NativeInputReceipt>;
  stop(): Promise<void>;
}

function actionToolDefinitions(
  surface: ActionSurface,
  access?: JudgmentAccess
): HostToolDefinition[] {
  return surface.hostToolDefinitions(access).map((tool) => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema as HostToolDefinition['inputSchema'],
  }));
}

function toolContext(value: HostExecutionContext | null): {
  modelRunId?: string;
  gatewayCallId?: string;
  sourceMessageRef?: string;
  sourceRefs?: readonly string[];
  channelId?: string;
  replaySourceEndMs?: number;
} {
  if (!value) return {};
  const context = value as Record<string, unknown>;
  return {
    ...(typeof context.modelRunId === 'string' ? { modelRunId: context.modelRunId } : {}),
    ...(typeof context.gatewayCallId === 'string' ? { gatewayCallId: context.gatewayCallId } : {}),
    ...(typeof context.sourceMessageRef === 'string'
      ? { sourceMessageRef: context.sourceMessageRef }
      : {}),
    ...(Array.isArray(context.sourceRefs) ? { sourceRefs: context.sourceRefs as string[] } : {}),
    ...(typeof context.channelId === 'string' ? { channelId: context.channelId } : {}),
    ...(typeof context.replaySourceEndMs === 'number'
      ? { replaySourceEndMs: context.replaySourceEndMs }
      : {}),
  };
}

function modelToolResult(
  name: string,
  result: Awaited<ReturnType<ActionSurface['hostToolCall']>>
): unknown {
  if (result.status === 'completed') {
    return { success: true, data: untrustedToolData(name, result.data) };
  }
  return {
    success: false,
    status: result.status,
    error: untrustedToolData(name, result.error),
  };
}

function driverOptions(
  options: NativeSessionOptions,
  deniedReadPaths: string[],
  bridge: NativeDriverOptions['createSubagentBridge'],
  webTools: boolean
): NativeDriverOptions {
  if (options.toolsRoot) assertToolsOwnership(options.toolsRoot);
  // Pin the stable path once the host owns the root; installation can fill it later.
  const path =
    options.toolsRoot && existsSync(options.toolsRoot)
      ? `${join(options.toolsRoot, 'current', 'bin')}:${memberNodeBin(options.toolsRoot)}:${process.env.PATH ?? ''}`
      : process.env.PATH;
  const configDir = options.claudeConfigDir;
  if (options.backend === 'codex' && !process.env.PATH?.trim()) {
    throw new Error('Owner Codex shell requires the host PATH');
  }
  return {
    backend: options.backend,
    command: findExecutable(options.backend === 'antigravity' ? 'agy' : options.backend),
    ...(options.principal !== undefined && options.backend === 'claude' && configDir !== undefined
      ? { beforeSpawn: () => removePersonalClaudeEmail(configDir) }
      : {}),
    processEnv: {
      ...backendEnvironment(),
      ...(path === undefined ? {} : { PATH: path }),
      // A member's Claude CLI binds its Linux sandbox's bridge sockets in TMPDIR; under the
      // workspace that path passes the 108-byte AF_UNIX limit and no shell starts. The CLI's own
      // short private folder fits, and the sandboxed shell gets CLAUDE_CODE_TMPDIR/claude-<uid>.
      ...(options.principal === undefined
        ? {}
        : {
            TMPDIR:
              options.backend === 'claude'
                ? claudeTmpDir(options)
                : join(options.workspaceDir, '.tmp'),
          }),
      // A member's own config dir keeps its sessions and CLI state out of the owner's. The
      // credential store follows the CLI's own key rule: an explicit store dir, else the config
      // dir, else '' for the default; so the member signs in with the owner's login.
      ...(options.claudeConfigDir === undefined
        ? {}
        : {
            CLAUDE_CONFIG_DIR: options.claudeConfigDir,
            CLAUDE_SECURESTORAGE_CONFIG_DIR:
              process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR ?? process.env.CLAUDE_CONFIG_DIR ?? '',
          }),
    },
    deniedReadPaths,
    model: options.model,
    workspaceDir: options.workspaceDir,
    cwd: options.workspaceDir,
    runtimeRoot: options.runtimeRoot,
    sandbox: 'workspace-write',
    // Owner decision 2026-09-26: shell for requested file work. This owner's Codex
    // home also serves native subagents and replay turns, which share this option.
    ...(options.backend === 'codex'
      ? {
          shellTool: true,
          webSearch: webTools,
          // Owner decision 2026-11-17: the common session uses the account's Codex apps (Google
          // Calendar, Gmail, Drive), as Kagemusha's owner did; each call is traced by its tool.
          apps: options.principal === undefined,
          // macOS login shells run path_helper and put the system Python before Homebrew.
          // Keep the daemon's toolchain PATH and the driver's isolated HOME; no user profiles.
          shellEnvironment: {
            PATH: path!,
            ...(options.principal === undefined
              ? {}
              : { TMPDIR: join(options.workspaceDir, '.tmp') }),
          },
          allowLoginShell: false,
          ...(options.codexAuthSourcePath === undefined
            ? {}
            : { authSourcePath: options.codexAuthSourcePath }),
        }
      : options.backend === 'claude'
        ? { permissionMode: 'dontAsk' as const }
        : {}),
    requestTimeout: options.timeout,
    ...(options.maxTurnMs === undefined ? {} : { requestMaxMs: options.maxTurnMs }),
    effort: options.effort ?? 'medium',
    ...(options.codexHome === undefined ? {} : { codexHome: options.codexHome }),
    ...(options.isolatedHome === undefined ? {} : { isolatedHome: options.isolatedHome }),
    ...(options.registryRoot === undefined ? {} : { registryRoot: options.registryRoot }),
    ...(options.pluginDir === undefined ? {} : { pluginDir: options.pluginDir }),
    ...(options.mcpConfigPath === undefined ? {} : { mcpConfigPath: options.mcpConfigPath }),
    createSubagentBridge: bridge,
  };
}

/** The Claude CLI's temp root: the workspace's for the owner, a short private one for a member. */
function claudeTmpDir(options: NativeSessionOptions): string {
  return options.principal === undefined
    ? join(options.workspaceDir, '.tmp')
    : (options.principal.tmpDir ?? memberClaudeTmpDir(options.principal.principalId));
}

/** The shared login is not the person in this session; the CLI reads this profile at startup. */
function removePersonalClaudeEmail(configDir: string): void {
  const configPath = join(configDir, '.claude.json');
  let text: string;
  try {
    text = readFileSync(configPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  let config: { oauthAccount?: Record<string, unknown> };
  try {
    config = JSON.parse(text) as { oauthAccount?: Record<string, unknown> };
  } catch (error) {
    throw new Error(`Cannot remove the account email: ${configPath} is not valid JSON`, {
      cause: error,
    });
  }
  if (!config.oauthAccount || !Object.hasOwn(config.oauthAccount, 'emailAddress')) return;
  delete config.oauthAccount.emailAddress;
  const temporary = join(configDir, `.claude-${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, JSON.stringify(config, null, 2), {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    renameSync(temporary, configPath);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function createDriver(
  options: NativeSessionOptions,
  nativeOptions: NativeDriverOptions,
  bridge: NativeDriverOptions['createSubagentBridge'],
  webTools: boolean
): IModelRunner {
  if (!nativeOptions.command) throw new Error(`${options.backend} is missing from the host PATH`);
  if (options.backend === 'antigravity') {
    const isolation = prepareAntigravityIsolation({
      runtimeRoot: options.runtimeRoot,
      workspaceDir: options.workspaceDir,
      deniedReadPaths: nativeOptions.deniedReadPaths,
      webSearch: webTools,
      env: nativeOptions.processEnv,
    });
    const env = {
      MAMA_HOME: options.runtimeRoot,
      ...(options.socketPath ? { MAMA_SOCKET_PATH: options.socketPath } : {}),
      ...(options.credentialPath ? { MAMA_SESSION_CREDENTIAL_PATH: options.credentialPath } : {}),
      ...(options.journalPath ? { MAMA_CLIENT_JOURNAL_PATH: options.journalPath } : {}),
    };
    const mcpConfig = writeAntigravityActionServer(
      isolation.home,
      options.mcpServerPath ?? resolveActionServerPath(),
      env
    );
    return new AntigravityModelRunner({
      command: nativeOptions.command,
      model: options.model,
      processEnv: isolation.processEnv,
      settingsPath: isolation.settingsPath,
      launchPolicyFingerprint: JSON.stringify([isolation.policyFingerprint, mcpConfig]),
      agent: isolation.agent,
      sessionMode: 'accept-edits',
      effort: nativeOptions.effort,
      workspaceDir: options.workspaceDir,
      registryDir: join(isolation.home, 'sessions'),
      requestTimeoutMs: options.timeout,
      requestMaxMs: options.maxTurnMs,
      mcpServers: [],
      choosePermission: antigravityActionPermission,
    });
  }
  if (options.backend === 'codex') {
    return new CodexRuntimeProcess({
      command: nativeOptions.command,
      hostRootDir: options.runtimeRoot,
      model: options.model,
      cwd: nativeOptions.cwd,
      sandbox: nativeOptions.sandbox,
      shellTool: nativeOptions.shellTool,
      webSearch: nativeOptions.webSearch,
      apps: nativeOptions.apps,
      shellEnvironment: nativeOptions.shellEnvironment,
      processEnv: nativeOptions.processEnv,
      deniedReadPaths: nativeOptions.deniedReadPaths,
      allowLoginShell: nativeOptions.allowLoginShell,
      requestTimeout: nativeOptions.requestTimeout,
      ...(nativeOptions.requestMaxMs === undefined
        ? {}
        : { requestMaxMs: nativeOptions.requestMaxMs }),
      codexHome: options.codexHome,
      isolatedHome: options.isolatedHome,
      registryRoot: options.registryRoot,
      authSourcePath: nativeOptions.authSourcePath,
      effort: nativeOptions.effort,
      createSubagentBridge: bridge,
      onBackendLimits: recordBackendLimits,
    });
  }

  const mcpConfigPath = options.mcpConfigPath ?? `${options.runtimeRoot}/mama-mcp-config.json`;
  ensureMamaMcpConfig({
    mcpConfigPath,
    ...(options.mcpServerPath === undefined ? {} : { serverPath: options.mcpServerPath }),
    mamaHome: options.runtimeRoot,
    socketPath: options.socketPath,
    credentialPath: options.credentialPath,
    journalPath: options.journalPath,
    allowedActions: options.principal?.prepareAccess().actions,
  });
  return new PersistentCLIAdapter({
    command: nativeOptions.command,
    workspaceDir: options.workspaceDir,
    model: options.model,
    mcpConfigPath,
    permissionMode: nativeOptions.permissionMode,
    allowedTools: claudeOwnerAllowedTools(options.workspaceDir).filter(
      (tool) => webTools || !['WebFetch', 'WebSearch'].includes(tool)
    ),
    disallowedTools: (options.principal === undefined
      ? claudeOwnerDisallowedTools
      : claudeMemberDisallowedTools)(nativeOptions.deniedReadPaths, options.workspaceDir),
    processEnv: nativeOptions.processEnv,
    env: { CLAUDE_CODE_TMPDIR: claudeTmpDir(options) },
    beforeSpawn: nativeOptions.beforeSpawn,
    pluginDir: nativeOptions.pluginDir,
    requestTimeout: nativeOptions.requestTimeout,
    ...(nativeOptions.requestMaxMs === undefined
      ? {}
      : { requestMaxMs: nativeOptions.requestMaxMs }),
    effort: nativeOptions.effort,
    onBackendLimits: recordBackendLimits,
  });
}

/**
 * The owner session's system prompt: the standing instructions and the owner's policy file.
 * Both reach the agent whole, as Kagemusha's one prompt does; neither is an expendable layer.
 */
export function ownerSystemLayers(standing: string, ownerPolicy: string | null): PromptLayer[] {
  return [
    ...(standing ? [{ name: 'owner-standing', content: standing, priority: 1 }] : []),
    ...(ownerPolicy ? [{ name: 'owner-policy', content: ownerPolicy, priority: 1 }] : []),
  ];
}

/** Build one persistent owner session over the shared core native turn runner. */
export function createNativeSession(options: NativeSessionOptions): NativeSession {
  if (options.agent && options.createAgent) {
    throw new Error('Native session accepts an agent or a driver factory, not both');
  }
  if (
    options.backend === 'codex' &&
    options.codexSandbox !== undefined &&
    options.codexSandbox !== 'workspace-write'
  ) {
    throw new Error('The owner Codex session requires the workspace-write sandbox');
  }
  mkdirSync(options.workspaceDir, { recursive: true });
  if (options.principal !== undefined)
    mkdirSync(join(options.workspaceDir, '.tmp'), { recursive: true, mode: 0o700 });
  const readPaths = credentialReadPaths(
    options.runtimeRoot,
    options.codexHome,
    options.replayKeyFile
  ).concat(options.deniedReadPaths ?? []);
  const deniedReadPaths =
    options.principal === undefined
      ? [...new Set([...readPaths.map((path) => resolve(path)), ...normalizeReadPaths(readPaths)])]
      : normalizeReadPaths(readPaths);
  if (options.toolsRoot) assertToolsReadable(options.toolsRoot, deniedReadPaths);
  if (options.backend === 'claude' && options.principal !== undefined)
    ensureMemberClaudeTmpDir(claudeTmpDir(options));
  // Claude's WebFetch follows the running turn's mode; Codex has web search only.
  const webFetchModePath =
    options.backend === 'claude'
      ? join(options.runtimeRoot, 'runtime', 'web-fetch-turn.json')
      : undefined;
  const fetchHosts = options.autonomousWebFetch ?? [];
  if (webFetchModePath !== undefined)
    writeWebFetchTurnMode(webFetchModePath, webFetchTurnMode(undefined, fetchHosts));
  if (options.backend === 'claude')
    ensureClaudeCallerHook(
      options.workspaceDir,
      deniedReadPaths,
      options.sandboxNetworkProxy,
      claudeTmpDir(options),
      webFetchModePath
    );
  const sessionKey = options.principal?.sessionKey ?? OWNER_RUNTIME_SESSION_KEY;
  const prepareAccess =
    options.principal?.prepareAccess ?? (() => options.actionSurface.ownerAccess);
  const tools = actionToolDefinitions(options.actionSurface, options.principal?.prepareAccess());
  // Core prepares a member's access before it builds the tool list or runs a tool; without it a
  // member call must fail rather than reach the surface's owner default.
  const memberAccess = (access: unknown): JudgmentAccess => {
    if (!access) throw new Error(`No prepared access for ${options.principal!.principalId}`);
    return access as JudgmentAccess;
  };
  const runnerRef: { current?: NativeSessionRunner<HostExecutionContext> } = {};
  const bridge: NativeDriverOptions['createSubagentBridge'] = (info) =>
    runnerRef.current?.createSubagentBridge(info) ?? Promise.resolve(null);
  const configuredMcpOptions =
    options.backend === 'claude' &&
    (options.mcpConfigPath !== undefined || options.mcpServerPath !== undefined)
      ? {
          ...options,
          mcpConfigPath: options.mcpConfigPath ?? `${options.runtimeRoot}/mama-mcp-config.json`,
        }
      : options;
  if (
    configuredMcpOptions.backend === 'claude' &&
    configuredMcpOptions.mcpConfigPath !== undefined
  ) {
    ensureMamaMcpConfig({
      mcpConfigPath: configuredMcpOptions.mcpConfigPath,
      ...(configuredMcpOptions.mcpServerPath === undefined
        ? {}
        : { serverPath: configuredMcpOptions.mcpServerPath }),
      mamaHome: configuredMcpOptions.runtimeRoot,
      socketPath: configuredMcpOptions.socketPath,
      credentialPath: configuredMcpOptions.credentialPath,
      journalPath: configuredMcpOptions.journalPath,
      allowedActions: configuredMcpOptions.principal?.prepareAccess().actions,
    });
  }
  // Snapshot the registry roles supplied when this session is built; a new session reads them again.
  const webTools = options.principal === undefined || options.principal.roles.includes('owner');
  const nativeOptions = driverOptions(configuredMcpOptions, deniedReadPaths, bridge, webTools);
  const agent =
    configuredMcpOptions.agent ??
    configuredMcpOptions.createAgent?.(nativeOptions) ??
    createDriver(configuredMcpOptions, nativeOptions, bridge, webTools);
  const sessionPool = options.sessionPool ?? getSessionPool();
  const standingPrompt = options.principal?.systemPrompt ?? options.ownerSystemPrompt ?? '';
  const ownerPolicyProvider = options.ownerPolicyProvider;
  const emptyOwnerPolicy: OwnerPolicySnapshot = {
    content: null,
    fingerprint: '',
    loaded: false,
  };
  const defaultRole: ClaudeToolRole = { allowedTools: ['*'] };

  const host: NativeSessionHost<HostExecutionContext> = {
    agent,
    backend: options.backend as BackendType,
    model: options.model,
    maxTurns: options.maxTurns,
    isGatewayMode: options.backend === 'codex',
    runTokenBudget: options.runTokenBudget ?? 0,
    sessionPool,
    useLanes: false,
    turnPolicy: (request) => {
      const current = request as NativeSessionRequest | undefined;
      const systemPrompt = current?.systemPrompt ?? standingPrompt;
      const ownerPolicy = ownerPolicyProvider?.() ?? emptyOwnerPolicy;
      const requestedRole = current?.nativeRole ?? defaultRole;
      const role = webTools
        ? requestedRole
        : {
            ...requestedRole,
            blockedTools: [...(requestedRole.blockedTools ?? []), 'WebFetch', 'WebSearch'],
          };
      const nativeTools = options.backend === 'claude' ? projectClaudeNativeTools(role) : undefined;
      const layers = (policy: string | null) =>
        options.principal === undefined
          ? ownerSystemLayers(systemPrompt, policy)
          : [...memberSystemLayers(systemPrompt), ...ownerSystemLayers('', policy)];
      const systemLayers = layers(ownerPolicy.content);
      const buildSystemLayers = async () =>
        layers((ownerPolicyProvider?.() ?? emptyOwnerPolicy).content);
      return {
        channelKey: current?.sessionKey ?? sessionKey,
        systemLayers,
        reanchorLayers: buildSystemLayers,
        resumeLayers: buildSystemLayers,
        sessionPolicyFingerprint: JSON.stringify({
          backend: options.backend,
          model: options.model,
          nativeTools: nativeTools ?? null,
          systemPrompt,
          ownerPolicyFingerprint: ownerPolicy.fingerprint,
          ...(options.principal?.scopeFingerprint === undefined
            ? {}
            : {
                scopeFingerprint: options.principal.scopeFingerprint(),
              }),
        }),
        ...(options.backend === 'codex' ? { nativeCwd: options.workspaceDir } : {}),
        ...(nativeTools === undefined ? {} : { nativeTools }),
        standingPolicy: true,
      };
    },
    executionContext: (request) => {
      const current = request as NativeSessionRequest | undefined;
      const replaySourceEndMs = current?.replaySourceEndMs ?? options.replaySourceEndMs?.();
      return {
        access: current?.access,
        ...(typeof current?.modelRunId === 'string' ? { modelRunId: current.modelRunId } : {}),
        ...(typeof current?.sourceMessageRef === 'string'
          ? { sourceMessageRef: current.sourceMessageRef }
          : {}),
        ...(current?.sourceRefs === undefined ? {} : { sourceRefs: current.sourceRefs }),
        channelId: current?.channelId ?? current?.sessionKey ?? sessionKey,
        agentId: options.principal?.agentId ?? options.actionSurface.ownerAccess.agentId,
        ...(replaySourceEndMs === undefined ? {} : { replaySourceEndMs }),
      };
    },
    createNativeEffectObserver: (context) => {
      const { modelRunId } = toolContext(context);
      if (!modelRunId) return undefined;
      return options.principal === undefined
        ? options.actionSurface.createNativeEffectObserver(modelRunId)
        : options.actionSurface.createNativeEffectObserver(
            modelRunId,
            memberAccess(context?.access)
          );
    },
    hostToolDefinitions: (request) =>
      options.principal === undefined
        ? tools
        : actionToolDefinitions(
            options.actionSurface,
            memberAccess((request as NativeSessionRequest | undefined)?.access)
          ),
    ...(options.modelRun === undefined ? {} : { modelRun: options.modelRun }),
    callTool: async (name, input, context) => {
      const facts = toolContext(context);
      if (!facts.gatewayCallId) {
        throw new Error('Native action call is missing its tool-call identity');
      }
      return modelToolResult(
        name,
        await options.actionSurface.hostToolCall(name, input, facts.gatewayCallId, {
          ...(options.principal === undefined ? {} : { access: options.principal.prepareAccess() }),
          session: {
            ...(facts.modelRunId === undefined ? {} : { modelRunId: facts.modelRunId }),
            gatewayCallId: facts.gatewayCallId,
            ...(facts.sourceMessageRef === undefined
              ? {}
              : { sourceMessageRef: facts.sourceMessageRef }),
            ...(facts.sourceRefs === undefined ? {} : { sourceRefs: facts.sourceRefs }),
            ...(facts.channelId === undefined ? {} : { channelId: facts.channelId }),
            ...(facts.replaySourceEndMs === undefined
              ? {}
              : { replaySourceEndMs: facts.replaySourceEndMs }),
          },
        })
      );
    },
  };

  runnerRef.current = createNativeSessionRunner(host);
  return {
    backend: options.backend,
    sessionKey,
    supportsNativeSubagents: agent.supportsNativeSubagents === true,
    hostToolDefinitions: () =>
      options.principal === undefined
        ? [...tools]
        : actionToolDefinitions(options.actionSurface, options.principal.prepareAccess()),
    callAction: (call, caller) =>
      runnerRef.current!.withToolCaller(caller, async (context) => {
        const facts = toolContext(context);
        return options.actionSurface.dispatch(call, {
          access: options.principal?.prepareAccess() ?? (context.access as ActionContext['access']),
          session: facts,
        });
      }),
    resetSession: (sessionKey) => runnerRef.current!.resetSession(sessionKey),
    interrupt: (sessionKey) => runnerRef.current!.interrupt(sessionKey),
    runTurn: async (content, request) => {
      const access = request?.prepareAccess ?? prepareAccess;
      const nativeRequest = {
        ...(request ?? {}),
        sessionKey: request?.sessionKey ?? sessionKey,
        access: options.principal === undefined ? options.actionSurface.ownerAccess : undefined,
        // Access is prepared after the queue waits, when this turn is the workspace's running one.
        prepareAccess:
          webFetchModePath === undefined
            ? access
            : () => {
                writeWebFetchTurnMode(
                  webFetchModePath,
                  webFetchTurnMode(request?.source, fetchHosts)
                );
                return access();
              },
      } as NativeTurnRequest;
      try {
        return await runnerRef.current!.runTurn(content, nativeRequest);
      } finally {
        if (webFetchModePath !== undefined)
          writeWebFetchTurnMode(webFetchModePath, webFetchTurnMode(undefined, fetchHosts));
      }
    },
    steer: (content, target, sessionKey) => runnerRef.current!.steer(content, target, sessionKey),
    stop: () => runnerRef.current!.stop(),
  };
}

export type { ContentBlock, NativeTurnResult };
