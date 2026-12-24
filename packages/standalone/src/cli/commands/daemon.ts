import { createPrincipalRepository } from '@jungjaehoon/mama-core';
import { readDocumentToolkit } from '../../tools/document-toolkit.js';
import { syncMemberNode } from '../../runtime/member-node.js';
import { scheduleApprovalSweeps } from '../../runtime/approval-runtime.js';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { NativeTurnResult } from '@jungjaehoon/mama-core/runtime/native-turn';
import type { StimulusReceipt } from '@jungjaehoon/mama-core/runtime/runtime';
import type { OwnerMessageInput, TurnIntake } from '../../gateways/turn-contract.js';
import { TelegramGateway, type TelegramGatewayOptions } from '../../gateways/telegram.js';
import { DiscordGateway, type DiscordGatewayOptions } from '../../gateways/discord.js';
import { SlackGateway, type SlackGatewayOptions } from '../../gateways/slack.js';
import {
  OwnerMessageLedger,
  outboundLedgerKey,
  type OwnerSendOptions,
} from '../../gateways/telegram-message-ledger.js';
import {
  sourceDeltaStimulusId,
  stimulusFailureReason,
  type StimulusIntake,
} from '../../runtime/stimulus-delivery.js';
import { countInputsNotDone } from '../../runtime/waiting-input.js';
import {
  createOwnerRuntime,
  type OwnerRuntime,
  type OwnerRuntimeOptions,
} from '../../runtime/owner-runtime.js';
import { ownerMemoryScopes } from '../../runtime/action-surface.js';
import {
  startConnectorRuntime,
  coreIndexSink,
  type ConnectorRuntime,
  type ConnectorRuntimeOptions,
} from '../../runtime/connectors.js';
import {
  defaultConfigPath,
  fileDeliveryMessengers,
  loadConfig,
  type MessengerName,
  type W1Config,
} from '../../runtime/config.js';
import { declareModelCache } from '../../runtime/model-cache.js';
import { removeRetiredMemberTemp } from '../../runtime/member-paths.js';
import { physicalReadPath } from '../../runtime/backend-security.js';
import { sessionCredentialPath } from '../../runtime/session-credential.js';
import { ensureMamaMcpConfig, resolveActionServerPath } from '../runtime/action-mcp-config.js';
import type { SourceDelta } from '../../connectors/framework/polling-scheduler.js';
import { LOADABLE_CONNECTORS as OWNER_CONNECTORS } from '../../connectors/index.js';
import { createOwnerPolicyProvider } from '../../runtime/owner-policy.js';
import {
  createViewerServer as createDefaultViewerServer,
  type ViewerConnectorStatus,
  type ViewerRuntimeStatus,
  type ViewerServer,
  type ViewerServerOptions,
} from '../../api/viewer-server.js';
import { resolvePackageVersion } from '../../package-version.js';
import { readViewerMemoryStats } from '../../api/viewer-data.js';
import { ownerRuleIds } from '../../runtime/owner-authority.js';
import { resolvePrincipalAccess } from '../../runtime/principal-access.js';
import type { OwnerFileDeliveryResult } from '../../api/file-delivery.js';
import { createReportScheduler, type ReportScheduler } from '../../runtime/report-scheduler.js';
import {
  createReleaseCheck,
  npmBesideNode,
  releaseCheckPath,
  type ReleaseCheck,
} from '../runtime/release-check.js';
import { packageKind, runningPackageRoot } from '../runtime/install-kind.js';
import { requestUpdate } from '../runtime/update-request.js';
import {
  defaultServiceRun,
  systemdUnitState,
  type ServiceRun,
} from '../runtime/systemd-service.js';
import type { UpkeepEvent } from '../../runtime/upkeep-orders.js';
import { findDailyPages } from '../../wiki/wiki-read.js';
import { createTimeZoneSetting, localNow } from '../../runtime/timezone.js';
import { createOutboundEventRecorder } from '../../api/security-events.js';
import { startEgressProxy, type EgressProxy } from '../../runtime/egress-proxy.js';
import {
  acquireInstallLock,
  refuseWhileRestoring,
  daemonControlPaths,
  requestDaemonControl,
  startDaemonControl,
  type DaemonControlOp,
  type DaemonControlReply,
  type DaemonControlServer,
  type DrainCounts,
  type InstallLock,
} from '../runtime/daemon-control.js';
import { readUpdateJournal, updatePaths } from '../runtime/update-journal.js';
import { limitLines, readUsage, usageLines, type UsageReport } from '../../runtime/usage-report.js';
import { backendLimits, watchBackendLimits } from '../../runtime/backend-limits.js';
import { createAccountConnect, type AccountConnect } from '../../runtime/account-connect.js';
import { holdsOwnerRole } from '../../runtime/owner-authority.js';
import { createAccountStore, personalAccountsDir } from '../../runtime/account-store.js';
import { createPersonalSourceStore } from '../../runtime/personal-source-store.js';
import {
  deletePersonalSourceData,
  startPersonalSources,
  type PersonalSources,
} from '../../runtime/personal-source-runtime.js';
import { createPersonalKinds, personalKindRouter } from '../../connectors/personal/kinds.js';
import { RawStore } from '../../storage/source-archive.js';
import { recordConnectorPollOutcome } from '../../connectors/framework/event-index.js';
import { progressText } from '../../runtime/telegram-progress.js';

export const OWNER_PRINCIPAL_ID = 'owner';
const OWNER_AGENT_ID = 'owner-agent';
const OWNER_MEMORY_SCOPES = ownerMemoryScopes(OWNER_PRINCIPAL_ID, OWNER_CONNECTORS);

export interface DaemonLogger {
  info(line: string): void;
  error(line: string): void;
}

export interface DaemonGateway {
  updateProgress?: TelegramGateway['updateProgress'];
  prepareDeferredMemberInput?: TelegramGateway['prepareDeferredMemberInput'];
  beginStop?(): void | Promise<void>;
  drain?(): Promise<void>;
  sendMemberText?: import('../../api/member-records.js').MemberRecordsTelegram['sendMemberText'];
  memberTextDelivered?: import('../../api/member-records.js').MemberRecordsTelegram['memberTextDelivered'];
  retireMemberJobText?: import('../../api/member-records.js').MemberRecordsTelegram['retireMemberJobText'];
  /** This owner message has a delivered answer, an interruption notice included. */
  answered(sourceRef: string): boolean;
  requestMemberEnrollment?(sourceRef: string, ownerUserId: string, name?: string): Promise<void>;
  cancelMemberEnrollment?(principalId: string): void;
  interruptResponse?(sourceRef: string): Promise<void>;
  recoverPendingResponses(): Promise<void>;
  sendApprovalCard?: TelegramGateway['sendApprovalCard'];
  editApprovalCard?: TelegramGateway['editApprovalCard'];
  sendAccountPrompt?: TelegramGateway['sendAccountPrompt'];
  sendAccountNote?: TelegramGateway['sendAccountNote'];
  deleteChatMessage?: TelegramGateway['deleteChatMessage'];
  /** Recover one owner message as startup recovery does, leaving every other one alone. */
  recoverResponse(sourceRef: string): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  deliverResponse(sourceRef: string, response: string): Promise<void>;
  sendToOwner(text: string, idempotencyKey: string, options?: OwnerSendOptions): Promise<void>;
  sendFile(
    path: string,
    caption: string | undefined,
    operationId: string
  ): Promise<OwnerFileDeliveryResult>;
}

export interface DaemonPaths {
  mamaRoot: string;
  runtimeRoot: string;
  workspaceDir: string;
  downloadsDir: string;
  pluginDir: string;
  mcpConfigPath: string;
  socketPath: string;
  credentialPath: string;
  connectorsConfigPath: string;
  connectorsRoot: string;
  kagemushaDbPath: string;
  ownerMessageLedgerPath: string;
}

export interface DaemonIsolationOptions {
  config: W1Config;
  paths: DaemonPaths;
  mcpServerPath?: string;
}

export interface DaemonBootDependencies {
  createOwnerRuntime?: (options: OwnerRuntimeOptions) => Promise<OwnerRuntime>;
  createViewerServer?: (options: ViewerServerOptions) => ViewerServer;
  startConnectorRuntime?: (options: ConnectorRuntimeOptions) => Promise<ConnectorRuntime>;
  createTelegramGateway?: (options: TelegramGatewayOptions) => DaemonGateway;
  createDiscordGateway?: (options: DiscordGatewayOptions) => DaemonGateway;
  createSlackGateway?: (options: SlackGatewayOptions) => DaemonGateway;
  createReportScheduler?: typeof createReportScheduler;
  /** The daily release check; tests replace it so no boot asks the registry. */
  createReleaseCheck?: typeof createReleaseCheck;
  ensureIsolation?: (options: DaemonIsolationOptions) => void;
}

export interface DaemonBootOptions {
  home?: string;
  configPath?: string;
  config?: W1Config;
  logger?: DaemonLogger;
  mcpServerPath?: string;
  mode?: 'live' | 'replay';
  replay?: (context: DaemonReplayContext) => Promise<void>;
  dependencies?: DaemonBootDependencies;
  /** Named in the install lock and in `mama status`; defaults to the mode. */
  command?: string;
  /** Aborted by a signal or `mama stop`; boot unwinds at the next stage when it is. */
  signal?: AbortSignal;
  /** Called by the control socket's stop; without it, stop is refused until the command ends. */
  requestStop?: () => void;
  /**
   * Called once the config names the log file: `mama daemon` sends its own output there, rotated.
   * Tests and the replay commands leave it out, since they share their process's output.
   */
  captureOutput?: (logFile: string) => void;
}

export interface DaemonReplayContext {
  config: W1Config;
  paths: DaemonPaths;
  owner: OwnerRuntime;
  logger: DaemonLogger;
  timeZone: ReturnType<typeof createTimeZoneSetting>;
}

export interface DaemonHandle {
  readonly config: W1Config;
  readonly paths: DaemonPaths;
  readonly owner: OwnerRuntime;
  readonly viewer: ViewerServer | null;
  readonly connectors: ConnectorRuntime | null;
  readonly gateway: DaemonGateway | null;
  readonly gateways?: ReadonlyMap<MessengerName, DaemonGateway>;
  stop(): Promise<void>;
}

const defaultLogger: DaemonLogger = {
  info: (line) => console.log(line),
  error: (line) => console.error(line),
};

/**
 * A failed stage names what failed. Messages from this codebase never carry
 * secrets (tokens are read from the environment and never formatted into errors).
 */
function errorName(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const name = error.name.trim() !== '' ? error.name : 'Error';
  return `${name}: ${error.message}`;
}

export class StopDuringBootError extends Error {
  constructor() {
    super('Stopped during boot');
    this.name = 'StopDuringBootError';
  }
}

/** Every stage boot logs as `boot stage=<name>`; `mama doctor` reports only these names. */
export const BOOT_STAGES = [
  'config',
  'isolation',
  'owner_runtime',
  'viewer',
  'replay',
  'connectors',
  'messengers',
  'telegram',
  'telegram:disabled',
  'discord',
  'slack',
  'report_scheduler',
  'report_scheduler:route_unavailable',
  'personal_job_scheduler',
] as const;
export type BootStage = (typeof BOOT_STAGES)[number];

function stage(logger: DaemonLogger, name: BootStage, signal?: AbortSignal): void {
  if (signal?.aborted) throw new StopDuringBootError();
  logger.info(`boot stage=${name}`);
}

/** The auth.env names each messenger needs before it starts; `mama doctor` checks the same. */
export const MESSENGER_SECRETS = {
  telegram: ['MAMA_TELEGRAM_TOKEN'],
  discord: ['MAMA_DISCORD_TOKEN'],
  slack: ['MAMA_SLACK_TOKEN', 'MAMA_SLACK_APP_TOKEN'],
} as const satisfies Record<MessengerName, readonly string[]>;

function messengerSecrets(messenger: MessengerName): string[] {
  return MESSENGER_SECRETS[messenger].map((name) => {
    const value = process.env[name];
    if (!value?.trim()) throw new Error(`${name} is required`);
    return value;
  });
}

function stageFailed(logger: DaemonLogger, name: BootStage, error: unknown): void {
  logger.error(`boot stage=${name} failed error=${errorName(error)}`);
}

function stimulusAccepted(
  logger: DaemonLogger,
  kind: string,
  id: string,
  receipt: StimulusReceipt
): void {
  logger.info(`stimulus accepted kind=${kind} id=${id} state=${receipt.state}`);
}

function stimulusFailed(
  logger: DaemonLogger,
  kind: string,
  id: string,
  error: unknown,
  modelRunId: string | null = null
): void {
  logger.error(
    `stimulus failed kind=${kind} id=${id} model_run_id=${modelRunId} reason=${stimulusFailureReason(error)}`
  );
}

function stimulusDelivered(logger: DaemonLogger, row: MailboxRow, modelRunId: string | null): void {
  logger.info(
    `stimulus delivered kind=${row.kind ?? 'unknown'} id=${row.stimulusId} model_run_id=${modelRunId}`
  );
}

/** Physical paths: a symlinked workspace must not reach the directories it is kept apart from. */
export function pathsOverlap(left: string, right: string): boolean {
  const inside = (parent: string, child: string): boolean => {
    const local = relative(physicalReadPath(parent), physicalReadPath(child));
    return local === '' || (local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local));
  };
  return inside(left, right) || inside(right, left);
}

function sourceForRef(ref: string): MessengerName {
  if (ref.startsWith('telegram:')) return 'telegram';
  if (ref.startsWith('discord:')) return 'discord';
  if (ref.startsWith('slack:')) return 'slack';
  throw new Error('Owner message reference has no supported messenger prefix');
}

export function validateDeliveryRoutes(config: W1Config): void {
  const active = {
    telegram:
      config.telegram.enabled &&
      Boolean(
        config.telegram.owner_chat_id &&
        config.telegram.allowed_chats.includes(config.telegram.owner_chat_id)
      ),
    discord: Boolean(
      config.discord?.enabled &&
      config.discord.owner_channel_id &&
      config.discord.allowed_channels.includes(config.discord.owner_channel_id)
    ),
    slack: Boolean(
      config.slack?.enabled &&
      config.slack.owner_channel_id &&
      config.slack.allowed_channels.includes(config.slack.owner_channel_id)
    ),
  };
  // Only the routes name a messenger; delivery also holds text such as interrupted_notice.
  for (const purpose of ['reports', 'notifications', 'security_alerts'] as const) {
    const messenger: MessengerName = config.delivery?.[purpose] ?? 'telegram';
    if (!active[messenger])
      throw new Error(
        `delivery.${purpose} targets ${messenger}, which is disabled or has no allowlisted owner channel`
      );
  }
}

/**
 * The instant closing summaries start being ordered: written once, at the first start that runs
 * upkeep, so items closed before it are left to the one-time summary script.
 */
export function upkeepCloseSince(path: string, now = Date.now()): number {
  if (existsSync(path)) {
    const stored = (JSON.parse(readFileSync(path, 'utf8')) as { closeSince?: unknown }).closeSince;
    if (typeof stored !== 'number' || !Number.isSafeInteger(stored))
      throw new Error(`${path} has no closeSince epoch`);
    return stored;
  }
  mkdirSync(dirname(path), { recursive: true });
  // Written once and read at every start: a partial file would stop each boot, so it appears whole.
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify({ closeSince: now }, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, path);
  return now;
}

export function pathsFor(configPath: string, config: W1Config): DaemonPaths {
  const mamaRoot = dirname(configPath);
  const runtimeRoot = join(mamaRoot, 'runtime');
  const workspaceDir = config.agent.codex_cwd ?? join(mamaRoot, 'workspace');
  const pluginDir = join(mamaRoot, '.empty-plugins');
  const mcpConfigPath = config.agent.tools?.mcp_config ?? join(runtimeRoot, 'mama-mcp-config.json');
  const connectorsRoot = join(mamaRoot, 'connectors');
  const downloadsDir = join(mamaRoot, 'downloads');
  // The unsandboxed daemon writes downloads; the agent writes the workspace. Overlap would let the
  // agent swap download directories for symlinks and redirect the daemon's writes.
  if (pathsOverlap(workspaceDir, downloadsDir)) {
    throw new Error(`agent.codex_cwd must not contain or sit inside ${downloadsDir}`);
  }
  // The owner's native reads deny the raw stores (P6); a workspace there would be unreadable.
  if (pathsOverlap(workspaceDir, connectorsRoot)) {
    throw new Error(`agent.codex_cwd must not contain or sit inside ${connectorsRoot}`);
  }
  // The runtime directory holds the session credential and the running turn's web fetch mode;
  // an agent that could write there could open web fetch for a turn with no person in it.
  if (pathsOverlap(workspaceDir, runtimeRoot)) {
    throw new Error(`agent.codex_cwd must not contain or sit inside ${runtimeRoot}`);
  }
  // Backups are denied to the agents; a workspace there could not be read by its own agent.
  const backupsRoot = join(mamaRoot, 'backups');
  if (pathsOverlap(workspaceDir, backupsRoot)) {
    throw new Error(`agent.codex_cwd must not contain or sit inside ${backupsRoot}`);
  }
  return {
    mamaRoot,
    runtimeRoot,
    workspaceDir,
    downloadsDir,
    pluginDir,
    mcpConfigPath,
    socketPath: join(mamaRoot, 'runtime.sock'),
    credentialPath: sessionCredentialPath(mamaRoot),
    connectorsConfigPath: join(mamaRoot, 'connectors.json'),
    connectorsRoot,
    // Kagemusha's own database, read-only (archive connector: ~/.kagemusha/kagemusha.db).
    kagemushaDbPath: join(dirname(mamaRoot), '.kagemusha', 'kagemusha.db'),
    ownerMessageLedgerPath: join(runtimeRoot, 'owner-message-ledger.json'),
  };
}

/** Create only the native-process isolation files; never remove product state. */
export function ensureDaemonIsolation(options: DaemonIsolationOptions): void {
  const { config, paths } = options;
  // Member temp data under the old machine-wide parents is no longer under any session deny.
  removeRetiredMemberTemp();
  mkdirSync(paths.downloadsDir, { recursive: true, mode: 0o700 });
  mkdirSync(paths.workspaceDir, { recursive: true });
  const gitDir = join(paths.workspaceDir, '.git');
  mkdirSync(gitDir, { recursive: true });
  const headPath = join(gitDir, 'HEAD');
  if (!existsSync(headPath)) writeFileSync(headPath, 'ref: refs/heads/main\n', { mode: 0o600 });

  if (config.agent.backend === 'claude') {
    mkdirSync(paths.pluginDir, { recursive: true });
    ensureMamaMcpConfig({
      mcpConfigPath: paths.mcpConfigPath,
      serverPath: options.mcpServerPath ?? resolveActionServerPath(),
      mamaHome: paths.mamaRoot,
    });
  }
}

export function loggedOwnerIntake(
  intake: StimulusIntake & Pick<TurnIntake, 'deferIncoming'>,
  logger: DaemonLogger
): TurnIntake {
  return {
    // The gateway keeps a retired member's message as a durable envelope only through this.
    ...(intake.deferIncoming === undefined ? {} : { deferIncoming: intake.deferIncoming }),
    acceptOwnerMessage: (input: OwnerMessageInput) => {
      try {
        const receipt = intake.acceptOwnerMessage(input);
        stimulusAccepted(logger, 'owner_message', input.id, receipt);
        return receipt;
      } catch (error) {
        stimulusFailed(logger, 'owner_message', input.id, error);
        throw error;
      }
    },
    recordOwnerReply: (input) => intake.recordOwnerReply(input),
    ...(intake.isPending === undefined ? {} : { isPending: intake.isPending }),
    ...(intake.handedOffTo === undefined ? {} : { handedOffTo: intake.handedOffTo }),
    ...(intake.hasOwnerMessage === undefined ? {} : { hasOwnerMessage: intake.hasOwnerMessage }),
  };
}

async function stopOne(
  logger: DaemonLogger,
  name: string,
  stop: () => Promise<void> | void,
  errors: unknown[]
): Promise<void> {
  try {
    await stop();
  } catch (error) {
    errors.push(error);
    logger.error(`shutdown stage=${name} failed error=${errorName(error)}`);
  }
}

/** Open the W1 owner subject, then activate producers in their dependency order. */
export async function bootDaemon(options: DaemonBootOptions = {}): Promise<DaemonHandle> {
  const baseLogger = options.logger ?? defaultLogger;
  let lastError: { at: number; line: string } | null = null;
  const logger: DaemonLogger = {
    info: (line) => baseLogger.info(line),
    error: (line) => {
      lastError = { at: Date.now(), line: line.slice(0, 500) };
      baseLogger.error(line);
    },
  };
  const dependencies = options.dependencies ?? {};
  const configPath = options.configPath ?? defaultConfigPath(options.home ?? homedir());
  let config: W1Config;
  let paths: DaemonPaths;
  let owner: OwnerRuntime | undefined;
  let viewer: ViewerServer | null = null;
  let connectors: ConnectorRuntime | undefined;
  // Each person's own sources, collected under their scope (personal-connectors.md, C3).
  let personalSources: PersonalSources | undefined;
  let personalRaw: RawStore | undefined;
  let personalKindAdapters: ReturnType<typeof createPersonalKinds> | undefined;
  const personalKinds = personalKindRouter(() => personalKindAdapters);
  let messageLedger: OwnerMessageLedger | undefined;
  let gateway: DaemonGateway | null = null;
  // Approval cards go through Telegram, which starts after the owner runtime that proposes them.
  let approvalGateway: DaemonGateway | null = null;
  let accountConnect: AccountConnect | null = null;
  let approvalSweeps: ReturnType<typeof scheduleApprovalSweeps> | undefined;
  let stopLimitWatch: (() => void) | undefined;
  let approvalsRunning = 0;
  const gateways = new Map<MessengerName, DaemonGateway>();
  let reportScheduler: ReportScheduler | undefined;
  let releaseCheck: ReleaseCheck | undefined;
  let egressProxy: EgressProxy | undefined;
  let stopped = false;
  let deliveryReady = options.mode === 'replay';
  const startedAt = Date.now();
  let currentStage: BootStage = 'config';
  let booted = false;
  // The status report counts today's usage in the configured time zone, set at boot below.
  let statusTimeZone: ReturnType<typeof createTimeZoneSetting> | undefined;
  const command = options.command ?? (options.mode === 'replay' ? 'replay' : 'daemon');
  // The install's one process: taken before anything opens the database or rewrites settings.
  const control = daemonControlPaths(dirname(configPath));
  const lock: InstallLock = acquireInstallLock(control, command);
  let controlServer: DaemonControlServer | null = null;
  // One per open drain connection; while any is open, nothing new is claimed.
  const holds = new Set<{ since: number }>();
  // An update candidate's hold, from boot until the updater's `release` (update.md, steps 13-14).
  let updateHold: { since: number; to: string } | null = null;
  const claimsHeld = (): boolean => holds.size > 0 || updateHold !== null;

  // What a drain waits for: this process's own work. Runs and claims of an earlier boot are left
  // out: their process is gone, and such a claim (a dispatch the crash cut off) resolves only in
  // reconciliation, which the hold suspends. A claim is stamped when it is taken and renewed only
  // by this process's deliveries, so its time tells which boot owns it. A claimed input whose
  // native dispatch is uncertain is parked until reconciliation too; nothing starts from it.
  const drainCounts = (): DrainCounts & { turns: number } => {
    if (stopped) throw new Error('MAMA is stopping');
    if (!owner) return { running: 0, claimed: 0, turns: 0 };
    const adapter = owner.database.adapter;
    const { running, unclaimed } = adapter
      .prepare(
        `SELECT COUNT(*) AS running,
                COUNT(CASE WHEN parent_model_run_id IS NULL
                            AND json_extract(input_refs_json, '$.nativeInputId') IS NULL
                           THEN 1 END) AS unclaimed
           FROM model_runs WHERE status = 'running' AND created_at >= ?`
      )
      .get(startedAt) as { running: number; unclaimed: number };
    const { claimed } = adapter
      .prepare(
        `SELECT COUNT(*) AS claimed FROM mailbox_inputs m
          WHERE m.status = 'claimed' AND m.claimed_at >= ?
            AND NOT EXISTS (SELECT 1 FROM native_input_deliveries n
                             WHERE n.input_id = m.id AND n.state = 'uncertain')`
      )
      .get(startedAt) as { claimed: number };
    // A turn either runs a claimed input or is a top-level run without one (a probe); subagent
    // runs belong to their parent's turn.
    // A press running an approved write is a turn the drain waits for.
    return {
      running: running + approvalsRunning,
      claimed,
      turns: claimed + unclaimed + approvalsRunning,
    };
  };

  const statusReport = async (): Promise<Record<string, unknown>> => {
    const report: Record<string, unknown> = {
      pid: process.pid,
      command,
      version: resolvePackageVersion(),
      // What `mama update --node` confirms after it moves the managed Node.
      node: process.version,
      startedAt,
      stage: stopped ? 'stopping' : booted ? 'running' : currentStage,
      lastError,
      drain:
        holds.size === 0
          ? null
          : { holds: holds.size, since: Math.min(...[...holds].map((hold) => hold.since)) },
      update: updateHold,
    };
    // Stores close during a stop; what it reports then is that it is stopping.
    if (stopped) return report;
    if (owner) {
      const adapter = owner.database.adapter;
      report.runningTurns = adapter
        .prepare(
          `SELECT COALESCE(json_extract(input_refs_json, '$.sessionKey'), 'unknown') AS session,
                  COUNT(*) AS count
             FROM model_runs WHERE status = 'running' AND created_at >= ? GROUP BY 1 ORDER BY 1`
        )
        .all(startedAt);
      report.inputs = adapter
        .prepare(
          `SELECT status, COUNT(*) AS count FROM mailbox_inputs
            WHERE status IN ('pending', 'claimed') GROUP BY status ORDER BY status`
        )
        .all();
      report.usage = readUsage(adapter, Date.now(), statusTimeZone!.get());
    }
    report.limits = backendLimits();
    if (connectors) {
      const connectorRuntime = connectors;
      const health = await connectorRuntime.healthCheckAll();
      report.connectors = connectorRuntime.enabledConnectorNames.map((name) => ({
        name,
        healthy: health[name]?.healthy === true,
        lastPoll: health[name]?.lastPollTime?.toISOString() ?? null,
        error: health[name]?.error ?? null,
      }));
    }
    return report;
  };

  const stopOwned = async (): Promise<void> => {
    const errors: unknown[] = [];
    approvalSweeps?.cancel();
    stopLimitWatch?.();
    owner?.beginStop?.();
    // Quiesce every producer before awaiting any one of them. Transports and the database
    // remain available to completions that already own work.
    const producerStops = [...gateways].map(([name, active]) =>
      stopOne(logger, `${name}_intake`, () => active.beginStop?.(), errors)
    );
    if (reportScheduler)
      producerStops.push(
        stopOne(logger, 'report_scheduler', () => reportScheduler!.stop(), errors)
      );
    if (releaseCheck)
      producerStops.push(stopOne(logger, 'release_check', () => releaseCheck!.stop(), errors));
    if (connectors)
      producerStops.push(stopOne(logger, 'connectors', () => connectors!.stop(), errors));
    if (personalSources)
      producerStops.push(
        stopOne(
          logger,
          'personal_sources',
          async () => {
            await personalSources!.stopAll();
            personalRaw?.close();
          },
          errors
        )
      );
    if (viewer) producerStops.push(stopOne(logger, 'viewer', () => viewer!.stop(), errors));
    await Promise.all(producerStops);
    await Promise.all([
      ...[...gateways].map(([name, active]) =>
        stopOne(logger, `${name}_drain`, () => active.drain?.(), errors)
      ),
      ...(owner?.drain ? [stopOne(logger, 'owner_drain', () => owner!.drain(), errors)] : []),
      // A sweep under way records outcomes and edits cards: it ends before Telegram and the
      // database close.
      ...(approvalSweeps ? [approvalSweeps.settled()] : []),
    ]);
    for (const [name, active] of gateways) await stopOne(logger, name, () => active.stop(), errors);
    if (owner) await stopOne(logger, 'owner_runtime', () => owner!.stop(), errors);
    // After the owner: a turn still finishing may try the network and must still be refused.
    if (egressProxy) await stopOne(logger, 'egress_proxy', () => egressProxy!.close(), errors);
    if (errors.length > 0) throw new AggregateError(errors, 'Daemon shutdown failed');
  };

  const stopResources = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    let closed = false;
    try {
      await stopOwned();
      closed = true;
    } finally {
      if (controlServer) {
        await controlServer
          .close()
          .catch((error: unknown) =>
            logger.error(`shutdown stage=control failed error=${errorName(error)}`)
          );
      }
      // Released only once every store closed: after a failed stop something may still run, so
      // the install stays held until this process ends and the operating system lets it go.
      if (closed) lock.release();
    }
  };

  try {
    currentStage = 'config';
    // A half-switched install is neither the old one nor the restored one.
    refuseWhileRestoring(dirname(configPath));
    controlServer = await startDaemonControl(control, {
      status: statusReport,
      stop: () => {
        if (!options.requestStop) throw new Error(`${command} stops when it finishes`);
        options.requestStop();
      },
      probe: async () => {
        if (!booted || stopped || !owner) throw new Error('MAMA has not finished starting');
        // After the drain is idle the stop comes next, and it would cut the probe's turn off.
        if (holds.size > 0) throw new Error('A drain holds new work; probe after the restart');
        try {
          const probed = await owner.probeBackend();
          logger.info(
            `backend probe: ${config.agent.backend} answered in ${probed.ms} ms (model run ${probed.modelRunId ?? 'none'})`
          );
          return { backend: config.agent.backend, model: config.agent.model, ...probed };
        } catch (error) {
          // The turn's own failure is wrapped by the dispatch layer; its causes name what failed.
          const reason = stimulusFailureReason(error);
          logger.error(`backend probe: ${config.agent.backend} failed: ${reason}`);
          throw new Error(reason);
        }
      },
      hold: () => {
        const at = drainCounts();
        // Each turn that may still run takes at most max_turn_ms; nothing new starts.
        const perTurn = owner ? config.agent.max_turn_ms : 0;
        const hold = { since: Date.now() };
        holds.add(hold);
        logger.info(`drain: claims held running=${at.running} claimed=${at.claimed}`);
        return {
          boundMs: at.turns * perTurn + 60_000,
          counts: () => {
            const { running, claimed } = drainCounts();
            return { running, claimed };
          },
          release: () => {
            holds.delete(hold);
            logger.info('drain: claims released');
          },
        };
      },
      release: () => {
        const held = updateHold !== null;
        if (held) logger.info(`update: ${updateHold!.to} confirmed; claims released`);
        updateHold = null;
        return { held };
      },
    });
    if (options.signal?.aborted) throw new StopDuringBootError();
    config = options.config ?? loadConfig({ path: configPath, home: options.home });
    mkdirSync(dirname(config.logging.file), { recursive: true });
    // The service manager redirects only what comes before this point, to the crash log. From here
    // on the daemon's own log holds everything, from the first boot stage on.
    options.captureOutput?.(config.logging.file);
    stage(logger, 'config', options.signal);
    // An update candidate runs nothing until the updater has seen it boot and confirmed it: its
    // boot recovery claims nothing, so a rollback finds every input as it was (update.md step 13).
    const update = readUpdateJournal(updatePaths(dirname(configPath)).journal);
    if (update?.phase === 'candidate') {
      updateHold = { since: Date.now(), to: update.to };
      logger.info(`update: booted as the candidate for ${update.to}; claims held until confirmed`);
    }
    logger.info(
      `document toolkit: ${readDocumentToolkit(config.tools_root, (error) => logger.error(error.message)) ? 'present' : 'absent (run mama tools install)'}`
    );
    if (config.tools_root !== undefined && existsSync(config.tools_root)) {
      const node = syncMemberNode(config.tools_root);
      logger.info(`members' node: ${node.version} at ${node.path} (${node.how})`);
    } else logger.info("members' node: none (tools_root is not set or missing)");
    const timeZone = createTimeZoneSetting(config.timezone);
    statusTimeZone = timeZone;
    validateDeliveryRoutes(config);
    declareModelCache();
    paths = pathsFor(configPath, config);
    currentStage = 'isolation';
    const ensureIsolation = dependencies.ensureIsolation ?? ensureDaemonIsolation;
    ensureIsolation({
      config,
      paths,
      ...(options.mcpServerPath ? { mcpServerPath: options.mcpServerPath } : {}),
    });
    stage(logger, 'isolation', options.signal);

    currentStage = 'owner_runtime';
    const ownerPolicyProvider = createOwnerPolicyProvider(paths.mamaRoot);
    const ownerPolicy = ownerPolicyProvider();
    logger.info(`owner policy: ${ownerPolicy.loaded ? 'loaded' : 'none'}`);
    const deliverOwnerResponse = async (
      row: MailboxRow,
      result: NativeTurnResult
    ): Promise<void> => {
      const messenger = sourceForRef(row.stimulusId);
      const selected = gateways.get(messenger);
      if (!selected) throw new Error(`${messenger} gateway is not available for an owner response`);
      await selected.deliverResponse(row.stimulusId, result.response);
    };
    const deliverSourceResponse = async (
      row: MailboxRow,
      result: NativeTurnResult
    ): Promise<void> => {
      const text = result.response.trim();
      const tagIndex = Math.max(text.lastIndexOf('[notify]'), text.lastIndexOf('[ack]'));
      const routed = tagIndex >= 0 ? text.slice(tagIndex) : '';
      const route = routed.startsWith('[notify]')
        ? 'notify'
        : routed.startsWith('[ack]')
          ? 'ack'
          : 'untagged';
      logger.info(`delta report route=${route} id=${row.stimulusId}`);
      if (route !== 'notify') return;
      const content = routed.slice('[notify]'.length).trim();
      if (!content) {
        logger.error(
          `delta report route=notify has no message after the marker id=${row.stimulusId}`
        );
        return;
      }
      const selected = gateways.get(config.delivery?.notifications ?? 'telegram');
      if (!selected) throw new Error('Notification delivery messenger is not available');
      // A pass over a parked row lands here again with the stored result; a notification whose
      // first send may not have arrived goes out again instead of being refused on every pass.
      await selected.sendToOwner(content, row.stimulusId, { resendUncertain: true });
    };
    // Viewer and agent security alerts take the security route, resolved when an alert is sent
    // because the messengers start after the owner runtime.
    // A host notice on the notifications route; the key makes a repeat a no-op.
    const sendOwnerNotice = async (text: string, key: string): Promise<void> => {
      const selected = gateways.get(config.delivery?.notifications ?? 'telegram');
      if (!selected) throw new Error('Notification delivery messenger is not available');
      // A send that may not have arrived goes out again under the same key on the next try.
      await selected.sendToOwner(text, key, { resendUncertain: true });
    };
    const refusalText = (reason: 'usage_limit' | 'sign_in'): string =>
      reason === 'usage_limit'
        ? 'the model login reached its usage limit'
        : 'the model login is not signed in';
    // Warn once per limit window when it passes this share, before a refusal pauses delivery.
    const LIMIT_WARNING_PERCENT = 80;
    // Window -> the delivery key of its current warning, kept across retries of that warning;
    // an unknown reset gets a new key each time the share is crossed again.
    const warningKeys = new Map<string, string>();
    // Windows whose warning was sent or is in flight.
    const warnedWindows = new Set<string>();
    stopLimitWatch = watchBackendLimits((limits) => {
      for (const window of limits.windows) {
        // One warning per window: its reset time names it, and the next window warns again.
        const windowKey = `${limits.backend}:${limits.bucket ?? ''}:${window.window}:${window.resetsAt ?? 'unknown'}`;
        if (window.usedPercent < LIMIT_WARNING_PERCENT) {
          warnedWindows.delete(windowKey);
          warningKeys.delete(windowKey);
          continue;
        }
        if (warnedWindows.has(windowKey)) continue;
        const deliveryKey =
          warningKeys.get(windowKey) ??
          (window.resetsAt === null ? `${windowKey}:${Date.now()}` : windowKey);
        warningKeys.set(windowKey, deliveryKey);
        warnedWindows.add(windowKey);
        const resets =
          window.resetsAt === null
            ? 'at an unreported time'
            : localNow(window.resetsAt, timeZone.get());
        void sendOwnerNotice(
          `MAMA: the ${limits.backend} login has used ${Math.round(window.usedPercent)}% of its ${window.window} limit; it resets ${resets}. Delivery pauses if the limit is reached.`,
          `limit-warning:${deliveryKey}`
        ).catch((error: unknown) => {
          // Not sent: the next report over the share tries again with the same key.
          warnedWindows.delete(windowKey);
          logger.error(
            `limit warning not sent: ${error instanceof Error ? error.message : String(error)}`
          );
        });
      }
    });
    const sendSecurityAlert = async (text: string, key: string): Promise<void> => {
      const selected = gateways.get(config.delivery?.security_alerts ?? 'telegram');
      if (!selected) throw new Error('Security alert delivery messenger is not available');
      await selected.sendToOwner(text, key);
    };
    // Outbound attempts are seen, not blocked (W35).
    const outboundEvents = createOutboundEventRecorder({
      path: join(paths.mamaRoot, 'logs', 'security-events.jsonl'),
      replay: options.mode === 'replay',
      timeZone,
      sendToOwner: sendSecurityAlert,
      sendToMember: async (principalId, text, key) => {
        const telegram = gateways.get('telegram');
        if (!telegram?.sendMemberText)
          throw new Error('Personal security alert delivery is unavailable');
        const access = resolvePrincipalAccess(principalId, {
          adapter: owner!.database.adapter,
          ownerAccess: owner!.surface.ownerAccess,
          actionsFor: owner!.surface.catalog.actionsFor,
          agentId: `member-agent:${principalId}`,
        });
        if (!(await telegram.sendMemberText(access, text, key)))
          throw new Error('Personal security alert was not delivered');
      },
    });
    // The Claude shell sandbox's network goes through this deny-all proxy, which reports each
    // connection the way it reports a command (W35.4); the ports reach the workspace settings.
    egressProxy = await startEgressProxy((attempt) =>
      outboundEvents.record({
        time: new Date().toISOString(),
        class: 'outbound_connect',
        tool: 'sandbox proxy',
        summary: `${attempt.method} ${attempt.target} (${attempt.protocol} proxy)`,
        sendsData:
          attempt.method === 'CONNECT' ? null : ['POST', 'PUT', 'PATCH'].includes(attempt.method),
        modelRunId: null,
        callId: null,
      })
    );
    // A person's own Telegram DM, by their registered identity.
    const dmChatOf = (principalId: string): string =>
      (
        owner!.database.adapter
          .prepare(
            `SELECT external_id FROM external_identities
              WHERE principal_id = ? AND connector = 'telegram' AND namespace = 'private'`
          )
          .get(principalId) as { external_id: string }
      ).external_id;
    const telegramFor = (purpose: string) => {
      if (!approvalGateway?.sendAccountPrompt)
        throw new Error(`${purpose} needs the Telegram messenger, which is not running`);
      return approvalGateway;
    };
    // Connecting a person's own account in their DM (approvals.md, P2): the token is checked with
    // the running source's API, as the person, and stored under runtime/.
    accountConnect = createAccountConnect({
      accounts: createAccountStore(personalAccountsDir(paths.mamaRoot)),
      // Every kind is checked with its own adapter, as the person (#final review C1).
      identify: (service, secrets) => personalKinds.identify(service, secrets),
      dmChatOf,
      prompt: (chatId, text) => telegramFor('An account prompt').sendAccountPrompt!(chatId, text),
      deleteMessage: (chatId, messageId) =>
        telegramFor('Deleting a token message').deleteChatMessage!(chatId, messageId),
      say: (chatId, text) => telegramFor('An account note').sendAccountNote!(chatId, text),
      log: (line) => logger.error(`[accounts] ${line}`),
      // Offboarded or no longer an owner while the service answered: nothing is kept.
      mayConnect: (principalId) => {
        const principals = createPrincipalRepository(owner!.database.adapter);
        return (
          principals.findById(principalId)?.status === 'active' &&
          holdsOwnerRole(principals, principalId)
        );
      },
    });
    const ownerFactory = dependencies.createOwnerRuntime ?? createOwnerRuntime;
    owner = await ownerFactory({
      backend: config.agent.backend,
      model: config.agent.model,
      ...(config.agent.member_models === undefined
        ? {}
        : { memberModels: config.agent.member_models }),
      databasePath: config.database.path,
      socketPath: paths.socketPath,
      credentialPath: paths.credentialPath,
      runtimeRoot: paths.mamaRoot,
      // A credential stored again restarts a source already collecting on it (#final review I1).
      accountConnect: {
        ask: (principalId, service) =>
          accountConnect!.ask(principalId, service, () =>
            personalSources ? personalSources.start(principalId, service) : Promise.resolve()
          ),
      },
      // Personal sources start after the connectors stage; until then their actions say so.
      personalSources: {
        channels: (kind, secrets) => personalKinds.channels(kind, secrets),
        sources: () => personalSources ?? null,
        deleteData: (principalId, kind) =>
          deletePersonalSourceData(
            owner!.database.adapter,
            personalRaw!,
            join(paths.connectorsRoot, 'personal'),
            principalId,
            kind
          ),
      },
      ...(config.member_root === undefined ? {} : { memberRoot: config.member_root }),
      ...(config.tools_root === undefined ? {} : { toolsRoot: config.tools_root }),
      ownerDeniedReadPaths: [
        configPath,
        config.logging.file,
        paths.mcpConfigPath,
        // Outside HOME when the config root is; the directory covers the WAL files.
        dirname(paths.kagemushaDbPath),
        ...(config.jev ? [config.jev.keyFile, config.jev.vocabFile] : []),
      ],
      timeZone,
      replayKeyFile: config.jev?.keyFile,
      ...(config.jev?.enabled ? { jev: config.jev } : {}),
      workspaceDir: paths.workspaceDir,
      ownerPrincipalId: OWNER_PRINCIPAL_ID,
      commonChannelId: config.telegram.owner_chat_id,
      roomChannels: config.telegram.allowed_chats,
      ...(config.telegram.enabled && options.mode !== 'replay'
        ? {
            approvalCards: {
              sendCard: async (target, html, buttons) => {
                if (!approvalGateway?.sendApprovalCard)
                  throw new Error(
                    'Approval cards need the Telegram messenger, which is not running'
                  );
                // The common session's card goes to the common channel, a person's to their DM.
                const chatId =
                  target.principalId === null
                    ? config.telegram.owner_chat_id!
                    : (
                        owner!.database.adapter
                          .prepare(
                            `SELECT external_id FROM external_identities
                              WHERE principal_id = ? AND connector = 'telegram' AND namespace = 'private'`
                          )
                          .get(target.principalId) as { external_id: string }
                      ).external_id;
                const messageId = await approvalGateway.sendApprovalCard(chatId, html, buttons);
                return { chatId, messageId };
              },
              editCard: async (chatId, messageId, html) => {
                if (!approvalGateway?.editApprovalCard)
                  throw new Error(
                    'Approval cards need the Telegram messenger, which is not running'
                  );
                await approvalGateway.editApprovalCard(chatId, messageId, html);
              },
            } satisfies NonNullable<OwnerRuntimeOptions['approvalCards']>,
          }
        : {}),
      agentId: OWNER_AGENT_ID,
      ...(config.telegram.enabled && options.mode !== 'replay'
        ? {
            memberEnrollment: {
              cancelSelection: (principalId: string) =>
                gateways.get('telegram')?.cancelMemberEnrollment?.(principalId),
              requestSelection: async (sourceRef: string, ownerUserId: string, name?: string) => {
                const telegram = gateways.get('telegram');
                if (!telegram?.requestMemberEnrollment)
                  throw Object.assign(
                    new Error("Enrollment requires Telegram as the owner's messenger"),
                    { name: 'denied' }
                  );
                await telegram.requestMemberEnrollment(sourceRef, ownerUserId, name);
              },
            },
          }
        : {}),
      outboundAttempts: (event) => outboundEvents.record(event),
      sandboxNetworkProxy: {
        httpProxyPort: egressProxy.httpProxyPort,
        socksProxyPort: egressProxy.socksProxyPort,
      },
      scopes: OWNER_MEMORY_SCOPES,
      connectors: OWNER_CONNECTORS,
      rawPath: paths.connectorsRoot,
      effort: config.agent.effort,
      autonomousWebFetch: config.agent.autonomous_web_fetch ?? [],
      maxTurns: config.agent.max_turns,
      timeout: config.agent.timeout,
      maxTurnMs: config.agent.max_turn_ms,
      runTokenBudget: config.agent.run_token_budget,
      codexThreadTokenCap: config.agent.codex_thread_token_cap,
      ...(config.agent.codex_home === undefined ? {} : { codexHome: config.agent.codex_home }),
      codexSandbox: config.agent.codex_sandbox ?? 'workspace-write',
      ...(config.agent.backend === 'claude' ? { mcpConfigPath: paths.mcpConfigPath } : {}),
      pluginDir: paths.pluginDir,
      ...(config.delivery?.drive === undefined
        ? {}
        : {
            driveDelivery: {
              delivery: config.delivery.drive,
              stagingDir: join(paths.runtimeRoot, 'outgoing'),
            },
          }),
      messageLedger: () => messageLedger,
      prepareDeferredMemberInput: (id, input) => {
        if (!gateway?.prepareDeferredMemberInput)
          throw new Error('Deferred member input requires its Telegram gateway');
        return gateway.prepareDeferredMemberInput(id, input);
      },
      memberRecordsTelegram: () =>
        gateway?.sendMemberText &&
        gateway.memberTextDelivered &&
        gateway.retireMemberJobText &&
        gateway.sendFile
          ? {
              sendFile: gateway.sendFile.bind(gateway),
              sendMemberText: gateway.sendMemberText.bind(gateway),
              memberTextDelivered: gateway.memberTextDelivered.bind(gateway),
              retireMemberJobText: gateway.retireMemberJobText.bind(gateway),
            }
          : undefined,
      attachmentPorts: {
        downloadsDir: paths.downloadsDir,
        connectors: () => connectors?.registry ?? null,
        ...Object.fromEntries(
          fileDeliveryMessengers(config).map((messenger) => [
            messenger,
            () => gateways.get(messenger) ?? null,
          ])
        ),
      },
      ...(config.wiki?.enabled
        ? {
            wiki: {
              enabled: true,
              vaultPath: config.wiki.vaultPath!,
              wikiDir: config.wiki.wikiDir!,
            },
          }
        : {}),
      formattingRoutes: {
        reports: config.delivery?.reports ?? 'telegram',
        notifications: config.delivery?.notifications ?? 'telegram',
      },
      ownerPolicyProvider,
      deliveryReady: () => deliveryReady,
      claimsHeld,
      onPersonalJobError: (error) =>
        logger.error(`personal job scheduler failed reason=${stimulusFailureReason(error)}`),
      ...(options.mode === 'replay'
        ? {}
        : {
            onOwnerResult: deliverOwnerResponse,
            progressText: progressText(config.delivery?.progress_text),
            onCommonProgress: async (ref, text) => {
              await gateways.get('telegram')?.updateProgress?.(ref, undefined, text);
            },
            onMemberProgress: async (ref, principal, text) => {
              await gateways.get('telegram')?.updateProgress?.(ref, principal, text);
            },
            onMemberResult: deliverOwnerResponse,
            onStimulusUncertain: async (row) => {
              logger.error(
                `stimulus parked uncertain kind=${row.kind ?? 'unknown'} mailbox_id=${row.id}`
              );
              if (row.kind !== 'owner_message') return;
              const selected = gateways.get(sourceForRef(row.stimulusId));
              if (!selected)
                throw new Error('Owner messenger is not available for an interrupted response');
              // Only this message: a sweep would tell messages still in flight that they were
              // interrupted, and their answers would then be dropped as already delivered.
              await selected.recoverResponse(row.stimulusId);
            },
            closeUncertain: {
              ownerAnswered: (row) =>
                gateways.get(sourceForRef(row.stimulusId))?.answered(row.stimulusId) ?? false,
              onClosed: (row, followUp) =>
                logger.info(
                  `stimulus closed after uncertain kind=${row.kind ?? 'unknown'} mailbox_id=${row.id} follow_up=${followUp}`
                ),
            },
            onSourceResult: deliverSourceResponse,
            onScheduledResult: async (row, result) => {
              if (!reportScheduler)
                throw new Error('Report scheduler is not available for a scheduled result');
              await reportScheduler.onResult(row, result);
            },
            // The scheduler starts after the owner runtime; a report queued before it runs as queued.
            reportStale: (row) => reportScheduler?.staleReason(row) ?? null,
          }),
      onStimulusDead: (row, reason) =>
        logger.error(
          `stimulus parked dead kind=${row.kind ?? 'unknown'} mailbox_id=${row.id} reason=${stimulusFailureReason(reason)}`
        ),
      onStimulusRefused: async (_row, refusal) => {
        logger.error(
          `native delivery paused reason=${refusal.reason} until=${new Date(refusal.until).toISOString()}`
        );
        await sendOwnerNotice(
          `MAMA paused: ${refusalText(refusal.reason)}. Messages and source changes are kept and delivered from ${localNow(refusal.until, timeZone.get())}.`,
          `refusal:${refusal.since}`
        );
      },
      onStimulusRefusalCleared: async (refusal) => {
        logger.info(`native delivery resumed after reason=${refusal.reason}`);
        await sendOwnerNotice(
          `MAMA resumed after the pause that began ${localNow(refusal.since, timeZone.get())} (${refusalText(refusal.reason)}).`,
          `refusal-cleared:${refusal.since}`
        );
      },
      onLessonSearchFailed: (reason) => logger.error(`lesson recall failed reason=${reason}`),
      onStimulusSkipped: async (row, reason) => {
        logger.info(
          `stimulus skipped kind=${row.kind ?? 'unknown'} mailbox_id=${row.id} reason=${reason}`
        );
        if (
          options.mode === 'replay' ||
          row.kind !== 'owner_message' ||
          reason !== 'inactive_owner_sender'
        )
          return;
        const selected = gateways.get(sourceForRef(row.stimulusId));
        if (!selected?.interruptResponse)
          throw new Error('Owner messenger is not available for an interrupted response');
        await selected.interruptResponse(row.stimulusId);
      },
      onRecordOrderEvent: (event) => {
        const line = `record order ${event.type} delta=${event.deltaStimulusId} attempt=${event.attempt}${
          'order' in event ? ` order=${event.order}` : ''
        }${'reason' in event ? ` reason=${stimulusFailureReason(event.reason)}` : ''}`;
        if (event.type === 'lost') logger.error(line);
        else logger.info(line);
      },
      // Upkeep orders write the ledger from live state: a replay places none, but still serves an
      // order a live run left in the mailbox.
      upkeep: {
        closeSince: upkeepCloseSince(join(paths.runtimeRoot, 'upkeep-state.json')),
        fullReportHours: () => config.reports.full_report_hours,
        scan: options.mode !== 'replay',
        onEvent: (event: UpkeepEvent) => {
          const line = `upkeep ${event.kind} ${event.type}${
            event.type === 'ordered'
              ? ` order=${event.order} subjects=${event.subjects}`
              : ` subject=${event.subject}`
          }${'attempt' in event ? ` attempt=${event.attempt}` : ''}${
            'reason' in event ? ` reason=${stimulusFailureReason(event.reason)}` : ''
          }`;
          if (event.type === 'lost') logger.error(line);
          else logger.info(line);
        },
      },
      onStimulusDelivered: (row, modelRunId) => stimulusDelivered(logger, row, modelRunId),
      onStimulusFailed: (row, reason, modelRunId) =>
        stimulusFailed(logger, row.kind ?? 'unknown', row.stimulusId, reason, modelRunId),
    });
    stage(logger, 'owner_runtime', options.signal);

    currentStage = 'viewer';
    // Read once: the service manager running this daemon does not change while it runs, and the
    // lookup is a blocking command a request should not wait on.
    const bootService = serviceState(options.home ?? homedir());
    const viewerFactory = dependencies.createViewerServer ?? createDefaultViewerServer;
    viewer = viewerFactory({
      dispatch: owner.surface.dispatch,
      ownerAccess: owner.surface.ownerAccess,
      timeZone,
      reportStore: owner.reportStore,
      reportSseClients: owner.reportSseClients,
      wikiRoot: owner.wikiRoot,
      logPath: config.logging.file,
      securityEvents: {
        path: join(paths.mamaRoot, 'logs', 'security-events.jsonl'),
        replay: options.mode === 'replay',
        timeZone,
        sendToOwner: sendSecurityAlert,
      },
      getMemoryStats: () =>
        readViewerMemoryStats(owner!.database.adapter, Date.now(), owner!.surface.ownerAccess),
      getOwnerRuleIds: (ids) => ownerRuleIds(owner!.database.adapter, ids, OWNER_PRINCIPAL_ID),
      getRuntimeStatus: async () => {
        const report = await statusReport();
        return {
          running: true,
          version: String(report.version),
          backend: config.agent.backend,
          model: config.agent.model,
          startedAt,
          stage: String(report.stage),
          service: bootService,
          lastError: (report.lastError as ViewerRuntimeStatus['lastError']) ?? null,
          connectors: (report.connectors ?? []) as ViewerRuntimeStatus['connectors'],
          usage: (report.usage as UsageReport | undefined) ?? null,
          limits: report.limits as ViewerRuntimeStatus['limits'],
        };
      },
      getConnectorStatus: async (): Promise<ViewerConnectorStatus[]> => {
        if (!connectors) return [];
        const connectorRuntime = connectors;
        const health = await connectorRuntime.healthCheckAll();
        return connectorRuntime.enabledConnectorNames.map((name) => {
          const current = health[name];
          return {
            name,
            enabled: true,
            healthy: current?.healthy === true,
            lastPoll: current?.lastPollTime?.toISOString() ?? null,
            channelCount: connectorRuntime.channelCounts[name] ?? null,
          };
        });
      },
    });
    await viewer.start();
    logger.info(`viewer server listening on port=${String(viewer.port)}`);
    stage(logger, 'viewer', options.signal);

    if (options.mode === 'replay') {
      logger.info('replay collectors: disabled');
      currentStage = 'replay';
      if (!options.replay) throw new Error('Replay mode requires a replay feeder');
      await options.replay({ config, paths, owner, logger, timeZone });
      stage(logger, 'replay', options.signal);
      return {
        config,
        paths,
        owner,
        viewer,
        connectors: null,
        gateway: null,
        gateways,
        stop: stopResources,
      };
    }

    currentStage = 'connectors';
    const acceptSourceDelta = async (delta: SourceDelta): Promise<void> => {
      const id = sourceDeltaStimulusId(delta);
      try {
        const receipt = owner!.acceptSourceDelta(delta);
        stimulusAccepted(logger, 'source_delta', id, receipt);
      } catch (error) {
        stimulusFailed(logger, 'source_delta', id, error);
        throw error;
      }
    };
    const connectorFactory = dependencies.startConnectorRuntime ?? startConnectorRuntime;
    connectors = await connectorFactory({
      configPath: paths.connectorsConfigPath,
      timeZone,
      ...(config.wiki?.enabled
        ? { wikiRoot: resolve(config.wiki.vaultPath!, config.wiki.wikiDir!) }
        : {}),
      rawPath: paths.connectorsRoot,
      statePath: paths.connectorsRoot,
      kagemushaDbPath: paths.kagemushaDbPath,
      coreAdapter: owner.database?.adapter,
      acceptSourceDelta,
    });
    personalRaw = new RawStore(paths.connectorsRoot);
    personalKindAdapters = createPersonalKinds({
      timeZone,
      // The messenger's and the install's source bot, by the id a bot token starts with.
      reservedTelegramBots: () =>
        [process.env.MAMA_TELEGRAM_TOKEN, process.env.MAMA_TELEGRAM_SOURCE_TOKEN].flatMap(
          (token) => (token?.includes(':') ? [token.split(':')[0]!] : [])
        ),
    });
    personalSources = startPersonalSources({
      store: createPersonalSourceStore(owner.database.adapter),
      accounts: createAccountStore(personalAccountsDir(paths.mamaRoot)),
      kinds: personalKindAdapters,
      rawStore: personalRaw,
      indexSink: coreIndexSink(owner.database.adapter),
      root: join(paths.connectorsRoot, 'personal'),
      recordPollOutcome: (connector, outcome) =>
        recordConnectorPollOutcome(owner!.database.adapter, connector, outcome),
      log: (line) => logger.error(`[personal sources] ${line}`),
    });
    // Each source's first poll is network work: boot does not wait for it, and each failure is
    // the source's own row and log line.
    void personalSources
      .startAll()
      .then(() => logger.info(`personal sources: ${personalSources!.count()}`))
      .catch((error) =>
        logger.error(
          `[personal sources] start failed: ${error instanceof Error ? error.message : String(error)}`
        )
      );
    stage(logger, 'connectors', options.signal);

    currentStage = 'messengers';
    const intake = loggedOwnerIntake(owner.intake, logger);
    const ledgerPath = paths.ownerMessageLedgerPath;
    messageLedger = new OwnerMessageLedger(ledgerPath, { log: (line) => logger.info(line) });
    const filesRoot = join(paths.workspaceDir, 'files');
    if (config.telegram.enabled) {
      const [token] = messengerSecrets('telegram');
      const factory =
        dependencies.createTelegramGateway ?? ((options) => new TelegramGateway(options));
      gateway = factory({
        token,
        intake,
        registry: createPrincipalRepository(owner.database.adapter),
        memberIntake: (principalId, room) =>
          owner!.runtime.servesPrincipal(principalId)
            ? loggedOwnerIntake(owner!.memberIntake(principalId, room), logger)
            : owner!
                .serveMember(principalId)
                .then(() => loggedOwnerIntake(owner!.memberIntake(principalId, room), logger)),
        principalPaths: (principalId, room) => owner!.principalPaths(principalId, room),
        onMemberSelection: (selection) => owner!.completeMemberEnrollment(selection),
        recordMemberSelection: (exchange) => owner!.recordHostExchange(exchange),
        accountReplies: { claim: (reply) => accountConnect?.claim(reply) ?? null },
        approvals: {
          // An approved write is work like a turn: refused while an update or a drain holds new
          // work, and counted by the drain while it runs.
          press: async (input) => {
            if (claimsHeld())
              return { answer: 'MAMA is updating or stopping; press again in a minute.' };
            approvalsRunning += 1;
            try {
              return await owner!.approvals.press(input);
            } finally {
              approvalsRunning -= 1;
            }
          },
        },
        hostCommands: {
          status: async (target, ownerView) => {
            const report = await statusReport();
            const adapter = owner!.database.adapter;
            // A group reads the reply, so a member's count there is that group's inputs only.
            const waiting = countInputsNotDone(
              adapter,
              ownerView
                ? {}
                : target.kind === 'common'
                  ? { principalId: OWNER_PRINCIPAL_ID }
                  : {
                      principalId: target.principalId,
                      ...(target.room === undefined ? {} : { channel: target.room }),
                    }
            );
            const turns = (report.runningTurns ?? []) as Array<{ count: number }>;
            const sources = (report.connectors ?? []) as Array<{ name: string; healthy: boolean }>;
            const zone = timeZone.get();
            // A person's own DM shows their own usage; a group reads the reply, so it shows none.
            const ownAgent =
              target.kind === 'member' && target.room === undefined
                ? `member-agent:${target.principalId}`
                : null;
            const usage =
              ownerView || ownAgent !== null
                ? [
                    ...usageLines(
                      ownerView
                        ? (report.usage as UsageReport)
                        : {
                            ...(report.usage as UsageReport),
                            people: (report.usage as UsageReport).people.filter(
                              (person) => person.agentId === ownAgent
                            ),
                          }
                    ),
                    ...limitLines(backendLimits(), (ms) => localNow(ms, zone)),
                  ]
                : [];
            return {
              version: String(report.version),
              since: localNow(startedAt, zone),
              conversationRunning: owner!.turnRunning(target),
              inputsWaiting: waiting,
              ...(usage.length > 0 ? { usage } : {}),
              ...(ownerView
                ? {
                    owner: {
                      turnsRunning: turns.reduce((sum, turn) => sum + turn.count, 0),
                      sources: sources.map(({ name, healthy }) => ({ name, healthy })),
                    },
                  }
                : {}),
            };
          },
          startOver: (target) => owner!.startOver(target),
          stopTurn: (target) => owner!.stopTurn(target),
          update: async (origin) => {
            const result = requestUpdate({
              mamaRoot: paths.mamaRoot,
              home: options.home ?? homedir(),
              origin,
              version: resolvePackageVersion(),
              platform: process.platform,
              run: defaultServiceRun,
              uid: process.getuid!(),
              log: (line) => logger.info(line),
            });
            logger.info(`update requested result=${result.kind}`);
            if (result.kind !== 'busy') return result;
            return {
              kind: 'busy',
              source: result.source,
              since:
                result.since === null ? 'an unknown time' : localNow(result.since, timeZone.get()),
            };
          },
        },
        config: {
          enabled: true,
          allowedChats: config.telegram.allowed_chats,
          ownerChatId: config.telegram.owner_chat_id,
          polling: config.telegram.polling,
        },
        messageLedgerPath: ledgerPath,
        messageLedger,
        ...(config.delivery?.interrupted_notice === undefined
          ? {}
          : { interruptedNotice: config.delivery.interrupted_notice }),
        log: (line) => logger.info(line),
        onFatalError: (error) => {
          logger.error(`telegram fatal polling error=${stimulusFailureReason(error)}`);
          process.exit(1);
        },
        filesRoot,
        downloadsDir: paths.downloadsDir,
      });
      gateways.set('telegram', gateway);
      await gateway.start();
      // A replay returned before this point, so this is a live daemon.
      approvalGateway = gateway;
      // A write running at the last stop is unknown and never run again; an approved one runs.
      await owner.approvals.recover();
      // Cards that expired while MAMA was stopped say so now, not an hour from now (A8).
      await owner.approvals.sweep();
      approvalSweeps = scheduleApprovalSweeps(() => owner!.approvals.sweep(), {
        intervalMs: 60 * 60 * 1000,
        onError: (error) =>
          logger.error(`approval sweep failed error=${stimulusFailureReason(error)}`),
      });
      stage(logger, 'telegram', options.signal);
    } else stage(logger, 'telegram:disabled', options.signal);
    if (config.discord?.enabled) {
      const [token] = messengerSecrets('discord');
      const factory =
        dependencies.createDiscordGateway ?? ((options) => new DiscordGateway(options));
      const active = factory({
        token,
        intake,
        config: {
          enabled: true,
          ownerChannelId: config.discord.owner_channel_id,
          allowedChannels: config.discord.allowed_channels,
          ownerUserIds: config.discord.owner_user_ids,
        },
        messageLedgerPath: ledgerPath,
        messageLedger,
        ...(config.delivery?.interrupted_notice === undefined
          ? {}
          : { interruptedNotice: config.delivery.interrupted_notice }),
        filesRoot,
        downloadsDir: paths.downloadsDir,
        log: (line) => logger.info(line),
      });
      gateways.set('discord', active);
      await active.start();
      stage(logger, 'discord', options.signal);
    }
    if (config.slack?.enabled) {
      const [token, appToken] = messengerSecrets('slack');
      const factory = dependencies.createSlackGateway ?? ((options) => new SlackGateway(options));
      const active = factory({
        token,
        appToken,
        intake,
        config: {
          enabled: true,
          ownerChannelId: config.slack.owner_channel_id,
          allowedChannels: config.slack.allowed_channels,
          ownerUserIds: config.slack.owner_user_ids,
        },
        messageLedgerPath: ledgerPath,
        messageLedger,
        ...(config.delivery?.interrupted_notice === undefined
          ? {}
          : { interruptedNotice: config.delivery.interrupted_notice }),
        filesRoot,
        downloadsDir: paths.downloadsDir,
        log: (line) => logger.info(line),
      });
      gateways.set('slack', active);
      await active.start();
      stage(logger, 'slack', options.signal);
    }
    const reportRoute = config.delivery?.reports ?? 'telegram';
    if (gateways.has(reportRoute)) {
      currentStage = 'report_scheduler';
      const schedulerFactory = dependencies.createReportScheduler ?? createReportScheduler;
      reportScheduler = schedulerFactory({
        config: config.reports,
        ...(owner.wikiRoot === null
          ? {}
          : {
              dailyPages: {
                written: (day: string, since: number) =>
                  findDailyPages(owner!.wikiRoot!, day).some(
                    (path) => statSync(join(owner!.wikiRoot!, path)).mtimeMs >= since
                  ),
              },
            }),
        timeZone,
        statePath: join(paths.runtimeRoot, 'report-schedule-state.json'),
        alivePath: join(paths.runtimeRoot, 'report-schedule-alive.json'),
        intake: {
          acceptScheduled: (input) => {
            const receipt = owner!.intake.acceptScheduled(input);
            stimulusAccepted(logger, 'scheduled', input.id, receipt);
            return receipt;
          },
        },
        hasPendingReport: (report, hourKey) =>
          Boolean(
            owner!.database.adapter
              .prepare(
                `SELECT 1 FROM mailbox_inputs m LEFT JOIN native_input_deliveries n ON n.input_id = m.id WHERE m.principal_id = ? AND m.kind = 'scheduled' AND m.channel_key = 'schedule' AND m.status IN ('pending', 'claimed') AND (n.state IS NULL OR n.state != 'uncertain' OR (json_extract(m.payload_json, '$.report') = ? AND json_extract(m.payload_json, '$.hourKey') = ? AND EXISTS (SELECT 1 FROM native_turn_results r WHERE r.receipt_json = n.receipt_json AND r.principal_id = m.principal_id))) AND NOT (? != 'daily' AND m.status = 'pending' AND json_extract(m.payload_json, '$.report') IN ('full', 'reminder') AND json_extract(m.payload_json, '$.hourKey') != ?) LIMIT 1`
              )
              // A waiting reminder or full report of an earlier hour does not hold this hour's
              // back: delivery skips the stale one, so the latest is queued alongside it.
              .get(OWNER_PRINCIPAL_ID, report, hourKey, report, hourKey)
          ),
        sendToOwner: (text, key, sendOptions) =>
          gateways.get(reportRoute)!.sendToOwner(text, key, sendOptions),
        // Every messenger keys outbound text the same way in the one shared ledger.
        retireUndelivered: (key) => messageLedger!.retireUndelivered(outboundLedgerKey(key)),
        log: (line) => logger.info(line),
        onError: (error) =>
          logger.error(`report scheduler failed reason=${stimulusFailureReason(error)}`),
      });
      reportScheduler.start();
      stage(logger, 'report_scheduler', options.signal);
    } else stage(logger, 'report_scheduler:route_unavailable', options.signal);
    if (gateway?.sendMemberText) {
      owner.personalJobs.start();
      await owner.personalJobs
        .tick()
        .catch((error: unknown) =>
          logger.error(`personal job scheduler failed reason=${stimulusFailureReason(error)}`)
        );
      stage(logger, 'personal_job_scheduler', options.signal);
    }
    // Live only: a replay or backfill returned above, and never asks the registry.
    releaseCheck = (dependencies.createReleaseCheck ?? createReleaseCheck)({
      statePath: releaseCheckPath(paths.mamaRoot),
      current: resolvePackageVersion(),
      packageKind: packageKind(runningPackageRoot()),
      npmPath: npmBesideNode(),
      timeZone,
      log: (line) => logger.info(line),
      onError: (error) => logger.error(`release check failed error=${errorName(error)}`),
    });
    releaseCheck.start();
    deliveryReady = true;

    booted = true;
    return {
      config,
      paths,
      owner,
      viewer,
      connectors,
      gateway,
      gateways,
      stop: stopResources,
    };
  } catch (error) {
    if (error instanceof StopDuringBootError) {
      logger.info(`boot stopped before stage=${currentStage}`);
    } else {
      stageFailed(logger, currentStage, error);
      // A frozen error keeps its own shape; the stage is still in the log line above.
      if (error !== null && typeof error === 'object' && Object.isExtensible(error)) {
        Object.defineProperty(error, 'bootStage', { value: currentStage, enumerable: false });
      }
    }
    try {
      await stopResources();
    } catch {
      // Preserve the boot error; each cleanup failure was already logged by stopOne.
    }
    throw error;
  }
}

/**
 * Foreground entry for launchd, systemd, Docker or a terminal. Signals are taken before boot, so a
 * stop during boot unwinds what has started; `mama stop` asks through the control socket.
 */
export async function runDaemon(options: DaemonBootOptions = {}): Promise<void> {
  const controller = new AbortController();
  // A stop asked for through `mama stop` exits 0; one by a signal exits 128 + its number, as an
  // unhandled signal would, so a service that restarts only after a failure brings back a daemon
  // that was killed (a service manager's own stop does not restart it whatever the code).
  let signalExit: number | undefined;
  const requestStop = (): void => controller.abort();
  const onSigterm = (): void => {
    signalExit = 143;
    controller.abort();
  };
  const onSigint = (): void => {
    signalExit = 130;
    controller.abort();
  };
  // Once each: a second signal falls to Node's default and ends the process at once, a force stop;
  // the operating system releases the install lock with it.
  process.once('SIGTERM', onSigterm);
  process.once('SIGINT', onSigint);
  try {
    let daemon: DaemonHandle;
    try {
      daemon = await bootDaemon({ ...options, signal: controller.signal, requestStop });
    } catch (error) {
      if (error instanceof StopDuringBootError) {
        if (signalExit !== undefined) process.exitCode = signalExit;
        return;
      }
      throw error;
    }
    if (!controller.signal.aborted) {
      await new Promise<void>((resolve) =>
        controller.signal.addEventListener('abort', () => resolve(), { once: true })
      );
    }
    await daemon.stop();
    if (signalExit !== undefined) process.exitCode = signalExit;
  } finally {
    process.off('SIGTERM', onSigterm);
    process.off('SIGINT', onSigint);
  }
}

/** The install's control paths from its config path, as boot derives them. */
export function installControlPaths(options: { home?: string; configPath?: string } = {}) {
  const configPath = options.configPath ?? defaultConfigPath(options.home ?? homedir());
  return daemonControlPaths(dirname(configPath));
}

export async function askDaemon(
  op: DaemonControlOp,
  options: { home?: string; configPath?: string; timeoutMs?: number } = {}
): Promise<DaemonControlReply> {
  return await requestDaemonControl(installControlPaths(options), op, options.timeoutMs);
}

export interface LaunchdService {
  readonly loaded: boolean;
  /** The pid launchd reports for the running job, or null when it runs nothing. */
  readonly pid: number | null;
}

/** macOS only: this user's LaunchAgent (`launchctl print` exits 113 when it is not loaded). */
/**
 * The service manager running MAMA, as `mama status` and the viewer show it. A failing service
 * manager is reported in the line, not in place of the rest.
 */
export function serviceState(home: string, run: ServiceRun = defaultServiceRun): string | null {
  try {
    const launchd = launchdService();
    const unit = systemdUnitState(home, run);
    return launchd.loaded ? 'launchd (loaded)' : unit !== null ? `systemd (${unit})` : null;
  } catch (error) {
    return `unknown (${error instanceof Error ? error.message : String(error)})`;
  }
}

export function launchdService(): LaunchdService {
  if (process.platform !== 'darwin') return { loaded: false, pid: null };
  const result = spawnSync('launchctl', ['print', `gui/${process.getuid!()}/com.mama.server`], {
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status === 113) return { loaded: false, pid: null };
  if (result.status !== 0) {
    throw Object.assign(new Error('launchctl print failed'), {
      code: `LAUNCHCTL_${result.status ?? result.signal ?? 'UNKNOWN'}`,
    });
  }
  const pid = /^\s*pid = (\d+)\s*$/m.exec(result.stdout)?.[1];
  return { loaded: true, pid: pid === undefined ? null : Number(pid) };
}

/** Unload the LaunchAgent so KeepAlive cannot restart it; launchd sends the stop signal. */
export function bootoutLaunchdService(): void {
  const result = spawnSync('launchctl', ['bootout', `gui/${process.getuid!()}/com.mama.server`], {
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw Object.assign(new Error('launchctl bootout failed'), {
      code: `LAUNCHCTL_${result.status ?? result.signal ?? 'UNKNOWN'}`,
    });
  }
}
