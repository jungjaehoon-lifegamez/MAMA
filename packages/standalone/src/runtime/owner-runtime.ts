import type { ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import {
  createKnowledge,
  createPrincipalRepository,
  generateEmbedding,
  startRuntime,
  type ActionResult,
  type JudgmentAccess,
  type Knowledge,
  type KnowledgeOptions,
  type MemoryScopeRef,
  type RuntimeHandle,
} from '@jungjaehoon/mama-core';
import type { ActionDispatcher } from '@jungjaehoon/mama-core/api/dispatch';
import type { IModelRunner } from '@jungjaehoon/mama-core/runtime/drivers/types';
import { StimulusQuarantine, type StimulusDelivery } from '@jungjaehoon/mama-core/runtime/runtime';
import { initTokenEstimator } from '@jungjaehoon/mama-core/runtime/token-estimator';
import type { ApprovalActionPorts } from '../api/approval-actions.js';
import type { AttachmentActionPorts } from '../api/attachment-actions.js';
import type { MemberEnrollmentPorts, MemberSelection } from '../api/member-enrollment.js';
import type { MemberRecordsTelegram } from '../api/member-records.js';
import { createPersistentReportStore } from '../api/report-persistence.js';
import type { MemberConnectionEvent, OutboundAttemptEvent } from '../api/security-events.js';
import { createStoredSourceReader } from '../api/stored-source-reader.js';
import type { SandboxNetworkProxy } from '../cli/runtime/claude-caller-config.js';
import {
  retirePersonalTurnReceipt,
  type OwnerMessageLedger,
} from '../gateways/telegram-message-ledger.js';
import type {
  ConversationTarget,
  OwnerHostExchangeInput,
  OwnerMessageInput,
} from '../gateways/turn-contract.js';
import { createJevClient } from '../replay/jev-client.js';
import { ChatSources } from '../storage/chat-sources.js';
import { RawStore } from '../storage/source-archive.js';
import { ObsidianWriter } from '../wiki/obsidian-writer.js';
import { createAccountStore, personalAccountsDir } from './account-store.js';
import {
  createActionSurface,
  type ActionSurface,
  type ActionSurfaceOptions,
} from './action-surface.js';
import { createApprovalRuntime, type ApprovalRuntime } from './approval-runtime.js';
import type { Proposal } from './approval-store.js';
import {
  credentialReadPaths,
  ownerDataReadPaths,
  ownerNativeDataReadPaths,
} from './backend-security.js';
import type {
  MemberModel,
  RuntimeBackend,
  RuntimeEffort,
  RuntimeSandbox,
  W1DriveDeliveryConfig,
} from './config.js';
import { createConversation } from './conversation.js';
import { createConversationIntake, type MemberIntake } from './conversation-intake.js';
import { conversationProfile, memberRoomPath, type ProfileHost } from './conversation-profiles.js';
import { createConversations, type Conversations } from './conversations.js';
import { openCoreDatabase, type CoreDatabase } from './core-db.js';
import { memberPaths, setAsideMemberPaths, validateMemberRoot } from './member-paths.js';
import type { NativeDriverOptions } from './native-session.js';
import { holdsOwnerRole } from './owner-authority.js';
import { createOwnerPolicyProvider, type OwnerPolicyProvider } from './owner-policy.js';
import { ownerHelpTopics } from './owner-system-prompt.js';
import { createPersonalJobScheduler } from './personal-jobs.js';
import { personalNoticePayload } from './personal-notices.js';
import { deletePersonalSourceData } from './personal-source-runtime.js';
import { createPersonalSourceStore } from './personal-source-store.js';
import { memberAgentId, resolvePrincipalAccess } from './principal-access.js';
import { createRecordOrders, type RecordOrderEvent } from './record-orders.js';
import {
  createStimulusIntake,
  type StimulusDeliveryOptions,
  type StimulusIntake,
} from './stimulus-delivery.js';
import type { ProgressSink, ProgressText } from './telegram-progress.js';
import type { TimeZoneSetting } from './timezone.js';
import { closeUpkeepKind } from './upkeep-close.js';
import { createUpkeepOrders, type UpkeepEvent } from './upkeep-orders.js';
import { reconcileUpkeepKind } from './upkeep-reconcile.js';
import { writebackUpkeepKind } from './upkeep-writeback.js';
import { hasWaitingInput } from './waiting-input.js';

export interface OwnerRuntimeOptions {
  /** Prompts for a person's account token in their own DM (approvals.md, P2). */
  accountConnect?: ActionSurfaceOptions['accountConnect'];
  /** A person's own sources (personal-connectors.md, C2). */
  personalSources?: ActionSurfaceOptions['personalSources'];
  /** Approval cards in Telegram: send one, and edit one no press started (sweep, recovery). */
  approvalCards?: {
    sendCard: ApprovalActionPorts['sendCard'];
    editCard(chatId: string, messageId: number, html: string): Promise<void>;
  };
  prepareDeferredMemberInput?(id: string, input: OwnerMessageInput): Promise<OwnerMessageInput>;
  onPersonalJobError?: (error: unknown) => void;
  messageLedger?: () => OwnerMessageLedger | undefined;
  memberRecordsTelegram?: () => MemberRecordsTelegram | undefined;
  /** Native shell commands that open a network connection, reported as they start (W35). */
  outboundAttempts?: (event: OutboundAttemptEvent | MemberConnectionEvent) => void;
  backend: RuntimeBackend;
  model: string;
  memberModels?: Readonly<Record<string, MemberModel>>;
  databasePath: string;
  socketPath: string;
  credentialPath: string;
  runtimeRoot: string;
  timeZone: TimeZoneSetting;
  workspaceDir: string;
  ownerPrincipalId: string;
  commonChannelId?: string;
  roomChannels?: readonly string[];
  agentId: string;
  scopes: readonly MemoryScopeRef[];
  connectors?: readonly string[];
  rawPath: string;
  embedder?: NonNullable<KnowledgeOptions['embedder']>;
  memberRoot?: string;
  toolsRoot?: string;
  memberEnrollment?: Omit<MemberEnrollmentPorts, 'memberRoot' | 'serveMember'>;
  /** Additional configured owner locations (config, logging, custom MCP), denied only to members. */
  ownerDeniedReadPaths?: readonly string[];
  /** The process a conversation's turns run on; the installed CLI's by default. */
  createAgent?: (driver: NativeDriverOptions, target: ConversationTarget) => IModelRunner;
  onCommonProgress?: (ref: string, text: string) => Promise<void>;
  /** Progress wording, the defaults merged with delivery.progress_text. */
  progressText?: ProgressText;
  onMemberProgress?: ProgressSink;
  onMemberResult?: StimulusDeliveryOptions['onOwnerResult'];
  effort?: RuntimeEffort;
  /** Hosts a turn with no person in it may WebFetch (`agent.autonomous_web_fetch`). */
  autonomousWebFetch?: readonly string[];
  timeout: number;
  maxTurnMs?: number;
  runTokenBudget?: number;
  codexThreadTokenCap?: number;
  codexHome?: string;
  replayKeyFile?: string;
  /** The host's logging proxy for the Claude shell sandbox's network (W35.4). */
  sandboxNetworkProxy?: SandboxNetworkProxy;
  /** Jev key and vocabulary paths when the owner enabled Jev; with them the agent can call judge. */
  jev?: { keyFile: string; vocabFile: string };
  codexSandbox?: RuntimeSandbox;
  mcpConfigPath?: string;
  mcpServerPath?: string;
  pluginDir?: string;
  wiki?: {
    enabled: boolean;
    vaultPath: string;
    wikiDir: string;
  };
  formattingRoutes?: { reports: string; notifications: string };
  ownerPolicyProvider?: OwnerPolicyProvider;
  onOwnerResult?: StimulusDeliveryOptions['onOwnerResult'];
  onSourceResult?: StimulusDeliveryOptions['onSourceResult'];
  onScheduledResult?: StimulusDeliveryOptions['onScheduledResult'];
  reportStale?: StimulusDeliveryOptions['reportStale'];
  onStimulusDelivered?: StimulusDeliveryOptions['onDelivered'];
  onStimulusFailed?: StimulusDeliveryOptions['onFailed'];
  onStimulusUncertain?: StimulusDeliveryOptions['onUncertain'];
  onStimulusDead?: StimulusDeliveryOptions['onDead'];
  /** The provider refused a turn and native delivery paused; once per pause. */
  onStimulusRefused?: StimulusDelivery['onRefused'];
  /** The first turn after a pause settled. */
  onStimulusRefusalCleared?: StimulusDelivery['onRefusalCleared'];
  /** Live only: closes rows parked uncertain once their remaining duty has a place. */
  closeUncertain?: StimulusDeliveryOptions['closeUncertain'];
  /** Record-order outcomes (recorded, retry, lost); the daemon logs them. */
  onRecordOrderEvent?: (event: RecordOrderEvent) => void;
  /**
   * Ledger upkeep orders (docs/development/work/ledger-upkeep.md); live only. closeSince bounds
   * the closing summaries ordered: items closed earlier are summarized by a one-time script.
   */
  upkeep?: {
    closeSince: number;
    /** reports.full_report_hours: the board reconcile runs before the first one. */
    fullReportHours: () => readonly number[];
    /** False in a replay: its rows are still served, but no new order is placed. */
    scan: boolean;
    onEvent?: (event: UpkeepEvent) => void;
  };
  /** A lesson search that did not complete; the turn goes on with what the others found. */
  onLessonSearchFailed?: (reason: string) => void;
  /** A live delta acked without a turn (only history lines). */
  onStimulusSkipped?: StimulusDeliveryOptions['onSkipped'];
  /** Keep accepted inputs queued while product delivery ports are starting. */
  deliveryReady?: () => boolean;
  /**
   * True while a drain holds claims: no input of any kind is claimed, and claim renewal and stale
   * replay wait with them. Accepting goes on; claimed inputs still run.
   */
  claimsHeld?: () => boolean;
  maxTurns: number;
  attachmentPorts?: Pick<
    AttachmentActionPorts,
    'connectors' | 'telegram' | 'discord' | 'slack' | 'downloadsDir'
  >;
  /** delivery.drive from config with a daemon-owned staging directory; absent turns it off. */
  driveDelivery?: { delivery: W1DriveDeliveryConfig; stagingDir: string };
}

export interface OwnerRuntime {
  personalJobs: ReturnType<typeof createPersonalJobScheduler>;
  /** Decides and runs the proposals owners approve on their cards (approvals.md). */
  readonly approvals: ApprovalRuntime;
  readonly runtime: RuntimeHandle;
  readonly database: CoreDatabase;
  readonly knowledge: Knowledge;
  readonly surface: ActionSurface;
  readonly reportStore: ReturnType<typeof createPersistentReportStore>;
  readonly reportSseClients: Set<ServerResponse>;
  readonly wikiRoot: string | null;
  readonly intake: StimulusIntake;
  readonly acceptSourceDelta: StimulusIntake['acceptSourceDelta'];
  readonly conversations: Conversations;
  serveMember(principalId: string): Promise<MemberIntake>;
  memberIntake(principalId: string, roomChannel?: string): MemberIntake;
  principalPaths(
    principalId: string,
    roomChannel?: string
  ): { workspaceDir: string; downloadsDir: string };
  completeMemberEnrollment(selection: MemberSelection): Promise<ActionResult>;
  recordHostExchange(input: OwnerHostExchangeInput): void;
  /** Whether a turn is running in this conversation now. */
  turnRunning(target: ConversationTarget): boolean;
  /**
   * Start a conversation over: its native context goes, its records stay. It is busy while a
   * turn of that person (the common session's, for the common conversation) runs or an input of
   * theirs waits. A member's own conversation is reset with their group conversations, as every
   * member reset is.
   */
  startOver(target: ConversationTarget): Promise<'started_over' | 'busy'>;
  /**
   * Stop the turn running in this conversation, keeping the session. The stopped input is left
   * uncertain, as any turn that fails after dispatch, so it is not run again and its message is
   * told it was interrupted. Inputs waiting behind it still run.
   */
  stopTurn(target: ConversationTarget): Promise<'stopped' | 'starting' | 'idle'>;
  /**
   * One real turn through the backend as this process runs it (the service's PATH, environment,
   * sandbox and model), in a session of its own that is reset afterwards, so no conversation
   * keeps anything of it. Setup uses it to prove the backend answers. A failure throws.
   */
  probeBackend(): Promise<{ modelRunId: string | null; ms: number }>;
  beginStop(): void;
  drain(): Promise<void>;
  stop(): Promise<void>;
}

/** Assemble the one owner database, catalog, conversations and mailbox runtime. */
export async function createOwnerRuntime(options: OwnerRuntimeOptions): Promise<OwnerRuntime> {
  // The session's system prompt is composed at its first turn; counting it before the tokenizer
  // loads used the byte estimate, which nearly doubles Korean text.
  await initTokenEstimator();
  const database = await openCoreDatabase({ path: options.databasePath });
  const principals = createPrincipalRepository(database.adapter);
  const roomChannels = options.roomChannels ?? [];
  const pathsOf = (id: string) => {
    if (options.memberRoot === undefined) throw new Error('Member paths require member_root');
    return memberPaths(options.memberRoot, id);
  };
  const reportStore = createPersistentReportStore({
    filePath: join(options.runtimeRoot, 'report-slots.json'),
  });
  const reportSseClients = new Set<ServerResponse>();
  let rawStore: RawStore | undefined;
  let wikiRoot: string | null = null;
  const conversations = createConversations({
    commonPrincipalId: options.ownerPrincipalId,
    roomChannels,
    credentialPath: (id) =>
      id === options.ownerPrincipalId ? options.credentialPath : pathsOf(id).credentialPath,
    roomPath: (id, room) => memberRoomPath(pathsOf(id).runtimeRoot, room),
    hasWaitingInput: (id) => hasWaitingInput(database.adapter, id, Date.now()),
  });
  try {
    rawStore = new RawStore(options.rawPath);
    const sourceStore = rawStore;
    const knowledge = createKnowledge({
      adapter: database.adapter,
      embedder: options.embedder ?? { embed: (text, role) => generateEmbedding(text, role) },
    });
    const activeMembers = principals.listMembers().filter((member) => member.status === 'active');
    if (activeMembers.length && options.memberRoot === undefined)
      throw new Error('Active members require member_root');
    const ownerDeniedPaths = options.memberRoot === undefined ? [] : ownerDataReadPaths(options);
    // A denied owner path that contains member_root would deny the members' own workspaces.
    const memberRoot =
      options.memberRoot === undefined
        ? undefined
        : validateMemberRoot(options.memberRoot, ownerDeniedPaths);
    // A person's DM keeps its messages in their personal records; a room and the common
    // conversation keep theirs in the common records.
    const chat = (target: ConversationTarget): ChatSources =>
      new ChatSources(
        sourceStore,
        database.adapter,
        target.kind === 'member' && target.room === undefined
          ? target.principalId
          : options.ownerPrincipalId,
        target.kind === 'common' ? options.agentId : memberAgentId(target.principalId)
      );
    const commonChat = chat({ kind: 'common' });
    // A member's personal copy of a host exchange; the common management copy is separate.
    const writeMemberHostExchange = (id: string, { message, reply }: OwnerHostExchangeInput) => {
      const archive = chat({ kind: 'member', principalId: id });
      archive.saveOwnerMessage({ ...message, senderPrincipalId: id });
      archive.saveReply({ ...reply, messageRef: message.id, author: 'host' });
    };
    const storedSourceReader = createStoredSourceReader({
      adapter: database.adapter,
      rawStore: () => sourceStore,
    });
    const wikiPorts = options.wiki?.enabled
      ? (() => {
          if (options.wiki.vaultPath.trim() === '' || options.wiki.wikiDir.trim() === '') {
            throw new Error('Enabled wiki requires vaultPath and wikiDir');
          }
          wikiRoot = isAbsolute(options.wiki.wikiDir)
            ? options.wiki.wikiDir
            : join(options.wiki.vaultPath, options.wiki.wikiDir);
          const writer = new ObsidianWriter(wikiRoot, '.');
          writer.ensureDirectories();
          return {
            vault: { path: writer.getWikiPath(), name: null },
            publisher: (
              pages: Parameters<
                NonNullable<import('../api/wiki-actions.js').WikiPorts['publisher']>
              >[0]
            ) => {
              const versioned = pages.some((page) => page.expectedContentVersion !== undefined);
              if (versioned) {
                writer.writePagesAtomically(pages);
                return;
              }
              for (const page of pages) writer.writePage(page);
              // No host-written index: the owner agent keeps the table of contents (Home.md),
              // as in the archive v5 layout; appended "Published" blocks only grew the page.
              writer.appendLog('compile', `Published ${pages.length} pages`);
            },
          };
        })()
      : {};
    /**
     * A person's own sources (C5): stopping waits for a poll in flight; deleting removes what they
     * collected and their rows. Offboarding does both; erasure stops before its export snapshot and
     * deletes only after the export was delivered and the files checked. A daemon without collectors
     * running (a replay) has nothing to stop; the data goes either way.
     */
    const stopPersonalSources = async (principalId: string): Promise<void> => {
      for (const source of createPersonalSourceStore(database.adapter).list(principalId))
        await options.personalSources?.sources()?.stop(principalId, source.kind);
    };
    const deletePersonalSources = (principalId: string): void => {
      const store = createPersonalSourceStore(database.adapter);
      for (const source of store.list(principalId)) {
        deletePersonalSourceData(
          database.adapter,
          sourceStore,
          join(options.rawPath, 'personal'),
          principalId,
          source.kind
        );
        store.remove(principalId, source.kind);
      }
    };
    const mailbox = () => conversations.runtime().mailbox!;
    const resumeQueued = (label: string) => () => {
      void conversations
        .runtime()
        .drainOnce()
        .catch((error: unknown) => console.error(label, error));
    };
    /** End a person's sessions and set their directories aside. */
    const retireAside = async (id: string): Promise<void> => {
      if (memberRoot === undefined) throw new Error('Member lifecycle requires member_root');
      await retire(id);
      setAsideMemberPaths(memberRoot, id);
    };
    const retire = (id: string): Promise<void> => {
      surface.releasePrincipal(id);
      return conversations.retire(id);
    };
    const surface = createActionSurface({
      commonChannelId: options.commonChannelId,
      ...(options.approvalCards === undefined
        ? {}
        : { approvalCards: { sendCard: options.approvalCards.sendCard } }),
      ...(options.accountConnect === undefined ? {} : { accountConnect: options.accountConnect }),
      ...(options.personalSources === undefined
        ? {}
        : { personalSources: options.personalSources }),
      runtimeRoot: options.runtimeRoot,
      skillPaths: {
        toolsRoot: options.toolsRoot,
        workspace: (id) =>
          id === options.ownerPrincipalId ? options.workspaceDir : pathsOf(id).workspaceDir,
      },
      documentPorts: {
        toolsRoot: options.toolsRoot,
        workspaceDir: options.workspaceDir,
        deniedReadPaths: [
          homedir(),
          ...credentialReadPaths(options.runtimeRoot, options.codexHome, options.replayKeyFile),
          ...ownerNativeDataReadPaths(options),
        ],
        ...(memberRoot === undefined
          ? {}
          : {
              principalPaths: (id: string) => conversations.running(id).paths,
              // Linked document resources have the same private-data boundary as native tools.
              principalDeniedReadPaths: (id: string) => conversations.running(id).deniedReadPaths(),
            }),
      },
      memberDirectoryChange: conversations.exclusive,
      adapter: database.adapter,
      ...(options.outboundAttempts === undefined
        ? {}
        : { outboundAttempts: options.outboundAttempts }),
      knowledge,
      ownerPrincipalId: options.ownerPrincipalId,
      agentId: options.agentId,
      scopes: options.scopes,
      connectors: options.connectors,
      storedSourceReader,
      timeZone: options.timeZone,
      configPath: join(options.runtimeRoot, 'config.yaml'),
      isOwnerMessageTurn: (sourceMessageRef, principalId) =>
        mailbox().readInput(sourceMessageRef, principalId)?.kind === 'owner_message',
      recordManagementReceipt: ({ callerPrincipalId, operationId, action, input, result }) => {
        const at = Date.now();
        const ref = `host:management:${operationId}`;
        commonChat.saveOwnerMessage({
          id: ref,
          channelKey: 'management',
          ...(callerPrincipalId === undefined ? {} : { senderPrincipalId: callerPrincipalId }),
          occurredAt: at,
          text: action,
          payload: { managementAction: action },
        });
        commonChat.saveReply({
          messageRef: ref,
          text: JSON.stringify({ action, input, result }),
          occurredAt: at,
          deliveryVerified: true,
          author: 'host',
        });
      },
      // Without member_root no member can be served or set aside, so no change may be committed.
      ...(memberRoot === undefined
        ? {}
        : {
            memberNotices: {
              mailbox,
              wake: () => {
                // The recipient delivery prepares service outside the common turn.
                void conversations
                  .runtime()
                  .drainOnce()
                  .catch((error: unknown) => options.onPersonalJobError?.(error));
              },
            },
            memberRecords: {
              root: memberRoot,
              isStopping: conversations.isStopping,
              // An erasure resumed during a drain would run past the stop that follows it.
              isReady: () => options.claimsHeld?.() !== true && (options.deliveryReady?.() ?? true),
              resumeQueued: resumeQueued('[Owner runtime] queued delivery resume failed'),
              rawStore: sourceStore,
              stopPersonalSources,
              deletePersonalSources,
              mailbox,
              ledger: () => options.messageLedger?.(),
              telegram: () => options.memberRecordsTelegram?.(),
              access: (principalId) => access({ kind: 'member', principalId }),
              turnChain: conversations.turnChain,
              retire,
              serve: conversations.serve,
              writeHostExchange: writeMemberHostExchange,
              recordExchange: (id, kind, ref, text, deliveryVerified) => {
                const archive = chat({ kind: 'member', principalId: id });
                if (archive.hasReply(ref)) return;
                const at = Date.now();
                archive.saveOwnerMessage({
                  id: ref,
                  channelKey: 'records',
                  occurredAt: at,
                  text: `Personal records ${kind === 'export' ? 'export' : 'erasure'} host receipt`,
                });
                archive.saveReply({
                  messageRef: ref,
                  text,
                  occurredAt: at,
                  deliveryVerified,
                  author: 'host',
                });
              },
            },
            memberLifecycle: {
              mailbox,
              isStopping: conversations.isStopping,
              isServed: conversations.isServed,
              resumeQueued: resumeQueued('[Member management] delivery failed'),
              turnChain: conversations.turnChain,
              resetSession: conversations.resetPerson,
              cancelQueued: (id, reason) => {
                if (reason === 'member_suspend') options.memberEnrollment?.cancelSelection?.(id);
                return mailbox().cancelQueued(id, reason);
              },
              retire: retireAside,
              removePersonalData: async (id) => {
                createAccountStore(personalAccountsDir(options.runtimeRoot)).removeAll(id);
                await stopPersonalSources(id);
                deletePersonalSources(id);
              },
              resume: async (id) => {
                // A suspended member may retain a session after an earlier stop/move failure.
                await retireAside(id);
                const resumedAt = Date.now();
                await surface.personalJobs.resume(id, resumedAt);
                principals.resume(id, resumedAt);
                try {
                  conversations.serve(id);
                } catch (error) {
                  // A failed preparation never leaves an active registry entry with a partial runtime.
                  principals.suspend(id, Date.now());
                  throw error;
                }
              },
            },
          }),
      ...(options.memberEnrollment === undefined
        ? {}
        : {
            memberEnrollment: {
              ...options.memberEnrollment,
              memberRoot,
              serveMember: (id) => {
                if (conversations.isStopping()) return 'next_start';
                // Serving recreates the member's paths; an erasure checks them against the
                // delivered export and serves the member itself when it ends.
                if (surface.memberRecords.excludePrincipals().includes(id)) return 'after_erasure';
                conversations.serve(id);
                return undefined;
              },
            },
          }),
      reportStore,
      reportSseClients,
      wikiPorts,
      attachmentPorts: {
        ...(options.attachmentPorts ?? {}),
        stored: storedSourceReader,
        workspaceDir: options.workspaceDir,
        principalPaths: (id) => conversations.running(id).paths,
      },
      ...(options.driveDelivery === undefined
        ? {}
        : { driveDelivery: { ...options.driveDelivery, workspaceDir: options.workspaceDir } }),
      ownerMessages: { exchanges: (since, before) => commonChat.exchanges(since, before) },
      helpTopics: ownerHelpTopics(
        options.backend,
        options.wiki?.enabled ?? false,
        options.jev !== undefined,
        options.driveDelivery !== undefined
      ),
      ...(options.jev === undefined
        ? {}
        : (() => {
            const jev = createJevClient(options.jev);
            // A judge call cites no observation; refs only name the batch a replay window lost.
            return { judge: { ask: (request) => jev.ask({ ...request, observationRefs: [] }) } };
          })()),
    });
    // The surface keeps its access object live: access.scopes resolves active partitions on use.
    const access = (target: ConversationTarget): JudgmentAccess =>
      target.kind === 'common'
        ? surface.ownerAccess
        : resolvePrincipalAccess(target.principalId, {
            adapter: database.adapter,
            ownerAccess: surface.ownerAccess,
            actionsFor: surface.catalog.actionsFor,
            agentId: memberAgentId(target.principalId),
            room: target.room,
            commonChannelId: options.commonChannelId,
          });
    const processStartedAt = Date.now();
    const recordOrders = createRecordOrders({
      adapter: database.adapter,
      accept: (stimulus) =>
        conversations.runtime().accept({ ...stimulus, principalId: options.ownerPrincipalId }),
      processStartedAt,
      ...(options.onRecordOrderEvent === undefined ? {} : { onEvent: options.onRecordOrderEvent }),
    });
    const upkeep =
      options.upkeep === undefined
        ? undefined
        : createUpkeepOrders({
            adapter: database.adapter,
            accept: (stimulus) =>
              conversations
                .runtime()
                .accept({ ...stimulus, principalId: options.ownerPrincipalId }),
            processStartedAt,
            kinds: [
              closeUpkeepKind({
                since: options.upkeep.closeSince,
                access: () => surface.ownerAccess,
                timeZone: () => options.timeZone.get(),
              }),
              writebackUpkeepKind({
                // The connectors the common session reads in full; the surface always states them,
                // and a missing list must not be read as "none" or as some wider grant.
                wideReadConnectors: () => {
                  if (surface.ownerAccess.connectorWideRead === undefined)
                    throw new Error('The common access states no connector-wide reads');
                  return surface.ownerAccess.connectorWideRead;
                },
                ownerPrincipalId: options.ownerPrincipalId,
                timeZone: () => options.timeZone.get(),
              }),
              reconcileUpkeepKind({
                knowledge,
                access: () => surface.ownerAccess,
                timeZone: () => options.timeZone.get(),
                fullReportHours: options.upkeep.fullReportHours,
              }),
            ],
            ...(options.upkeep.onEvent === undefined ? {} : { onEvent: options.upkeep.onEvent }),
          });
    const { intake, prepareDeferred, handToRoom } = createConversationIntake({
      conversations,
      adapter: database.adapter,
      principals,
      commonPrincipalId: options.ownerPrincipalId,
      roomChannels,
      access,
      chat,
      prepareDeferredInput: options.prepareDeferredMemberInput,
    });
    const host: ProfileHost = {
      options,
      database,
      surface,
      principals,
      turnChain: conversations.turnChain,
      readResult: (row) =>
        row.nativeDelivery?.receipt
          ? mailbox().nativeInputs.resultForReceipt(row.nativeDelivery.receipt, row.principalId)
          : null,
      ownerPolicyProvider:
        options.ownerPolicyProvider ?? createOwnerPolicyProvider(options.runtimeRoot),
      access,
      chat,
      memberRoot,
      ownerDeniedPaths,
      recordOrders,
      upkeep,
      rerouteOwnerMessage: handToRoom,
    };
    // A proposal's outcome joins the record it came from: the common record, or that person's
    // own (P6). It is the host's note, never an owner message: the reason is the agent's text.
    const recordApproval = (proposal: Proposal, line: string) => {
      const note = {
        ref: `host:approval:${proposal.id}:${proposal.status}`,
        occurredAt: Date.now(),
        text: `Approval ${proposal.id} for ${proposal.action}${proposal.reason ? ` (proposed: ${proposal.reason})` : ''}. ${line}`,
        metadata: { proposalId: proposal.id, status: proposal.status },
      };
      if (proposal.principalId === null) commonChat.saveHostNote(note);
      // During an erasure nothing new joins the person's record, or it would outlive the
      // erasure; the card in their DM still shows the outcome.
      else if (!surface.memberRecords.isBlocked(proposal.principalId))
        chat({ kind: 'member', principalId: proposal.principalId }).saveHostNote(note);
    };
    const approvals = createApprovalRuntime({
      store: surface.approvalStore,
      dispatch: surface.dispatch,
      accessFor: (principalId) =>
        access(principalId === null ? { kind: 'common' } : { kind: 'member', principalId }),
      deciderFor: (_chatId, userId) => {
        const person = principals.resolveByExternal('telegram', 'private', userId);
        return person?.kind === 'member' && person.status === 'active' ? person.principalId : null;
      },
      // Common cards: any active owner-role member. A DM's card: that person alone.
      mayDecide: (proposal, decider) =>
        proposal.principalId === null
          ? holdsOwnerRole(principals, decider)
          : decider === proposal.principalId,
      // The card as the owner was shown it, stored when it was proposed.
      cardFor: (proposal) => proposal.cardHtml ?? '',
      record: recordApproval,
      log: (line) => console.warn(`[approvals] ${line}`),
      // A person registered without a name is shown by id.
      nameOf: (principalId) => principals.findById(principalId)?.displayName ?? principalId,
      editCard: async (proposal, html) => {
        if (proposal.chatId === null || proposal.messageId === null || !options.approvalCards)
          return;
        await options.approvalCards.editCard(proposal.chatId, proposal.messageId, html);
      },
    });

    const socketDispatch: ActionDispatcher = Object.assign(
      async (...[call, context]: Parameters<ActionDispatcher>) => {
        const conversation = conversations.running(context.access.principalId);
        const caller = context.session?.nativeCaller;
        if (caller === undefined)
          return surface.dispatch(call, { ...context, access: conversation.access() });
        if (conversation.backend !== 'claude')
          throw new Error('Native caller attribution requires a served Claude session');
        return conversation.callAction(call, caller);
      },
      { contracts: surface.dispatch.contracts }
    );
    const runtime = await startRuntime({
      paths: { socketPath: options.socketPath },
      catalog: surface.catalog,
      dispatch: socketDispatch,
      principals: conversations.prepareAll(
        {
          create: (target) => createConversation(conversationProfile(target, host), host),
          isBlocked: surface.memberRecords.isBlocked,
          reports: {
            onUncertain: options.onStimulusUncertain,
            onRefused: options.onStimulusRefused,
            onRefusalCleared: options.onStimulusRefusalCleared,
            onDead: async (row, reason) => {
              if (personalNoticePayload(row)) {
                await surface.personalNotices.close(row);
                const ledger = options.messageLedger?.();
                if (ledger) retirePersonalTurnReceipt(ledger, row.stimulusId);
              }
              await options.onStimulusDead?.(row, reason);
            },
          },
        },
        activeMembers
          .map(({ principalId }) => principalId)
          .filter((id) => !surface.memberRecords.isBlocked(id))
      ),
      sessionFacts: ({ principalId }, request) => {
        const conversation = conversations.running(principalId);
        conversation.access();
        const ceiling = conversation.delivery.getReplaySourceEndMs();
        return {
          // A common call names its own message through its native caller.
          ...(conversation.target.kind === 'member' ? conversation.turnFacts() : {}),
          ...(ceiling === undefined ? {} : { replaySourceEndMs: ceiling }),
          ...(request.session?.nativeCaller === undefined
            ? {}
            : { nativeCaller: request.session.nativeCaller }),
        };
      },
      mailbox: { adapter: database.adapter },
      nativeSession: conversations.native,
      delivery: {
        ...conversations.delivery,
        deliverHost: surface.deliverManagement,
        prepareNative: async (row) => {
          await prepareDeferred(row);
          if (!personalNoticePayload(row)) return;
          const refuseInactive = () => {
            if (principals.findById(row.principalId)?.status !== 'active')
              throw new StimulusQuarantine('Personal notice person is no longer active');
          };
          refuseInactive();
          // Core calls this port before native admission, including scheduled inputs.
          // Serve-on-demand may wait here, in this recipient's delivery, never in the common
          // action. The one durable notice remains claimed without a native dispatch meanwhile.
          try {
            await conversations.serveOnLane(row.principalId);
          } catch (error) {
            // Suspend/offboard can finish while service waits for the directory lane.
            // That lifecycle cancellation is final; an active person's preparation error retries.
            refuseInactive();
            throw error;
          }
        },
        hostReady: () => !conversations.isStopping() && options.claimsHeld?.() !== true,
        excludePrincipals: surface.memberRecords.excludePrincipals,
        onSettled: surface.memberRecords.onSettled,
        onDead: (row, reason) => {
          surface.onManagementDead(row, reason);
          surface.memberRecords.onDead(row, reason);
          return conversations.delivery.onDead?.(row, reason);
        },
        onUncertain: (row, reason) => {
          surface.memberRecords.onUncertain(row, reason);
          return conversations.delivery.onUncertain?.(row, reason);
        },
        ready: () =>
          !conversations.isStopping() &&
          options.claimsHeld?.() !== true &&
          (options.deliveryReady?.() ?? true),
      },
      reclaimStaleSocket: true,
    });
    conversations.attach(runtime);
    recordOrders.recover();
    if (options.upkeep?.scan) upkeep?.start();
    // Recovered host inputs need no new Telegram update to run.
    resumeQueued('[Member management] recovery failed')();
    const commonIntake = createStimulusIntake(runtime, options.ownerPrincipalId, commonChat);
    // Gateway DMs and personal jobs serve active unserved members through the directory lane. A
    // served one needs no directory work; P9 restores its own known paths on the member chain.
    const serveMember = async (principalId: string): Promise<MemberIntake> => {
      const target = { kind: 'member' as const, principalId };
      access(target);
      await conversations.serveOnLane(principalId);
      return intake(target);
    };
    const personalJobs = createPersonalJobScheduler({
      adapter: database.adapter,
      store: surface.personalJobs,
      mailbox: mailbox(),
      intake: serveMember,
      blocked: surface.memberRecords.isBlocked,
      onError: (error) => options.onPersonalJobError?.(error),
    });
    let schedulerStop: Promise<void> | undefined;
    const beginStop = () => {
      if (conversations.isStopping()) return;
      conversations.beginStop();
      schedulerStop = personalJobs.stop();
      recordOrders.stop();
      upkeep?.stop();
      surface.memberRecords.stopRecovery();
      runtime.beginStop();
    };
    let drainPromise: Promise<void> | undefined;
    const drain = () =>
      (drainPromise ??= (async () => {
        beginStop();
        await runtime.stop();
        await schedulerStop;
        await surface.memberRecords.idle();
        await conversations.idle();
      })());
    let stopPromise: Promise<void> | undefined;
    const stop = () =>
      (stopPromise ??= (async () => {
        await drain();
        conversations.close();
        sourceStore.close();
        await database.close();
      })());
    surface.memberRecords.startRecovery();
    return {
      personalJobs,
      approvals,
      runtime,
      database,
      knowledge,
      surface,
      reportStore,
      reportSseClients,
      wikiRoot,
      conversations,
      intake: commonIntake,
      acceptSourceDelta: commonIntake.acceptSourceDelta,
      serveMember,
      memberIntake: (principalId, room) => {
        const target = {
          kind: 'member' as const,
          principalId,
          ...(room === undefined ? {} : { room }),
        };
        // Erasure owns restoration once it unserves the member. Intake callers must not
        // recreate a writer while the host takes and delivers that member's snapshot.
        if (!conversations.isRetired(principalId)) {
          if (conversations.isStopped())
            throw new Error('Cannot obtain member intake after runtime stop');
          access(target);
          if (!runtime.servesPrincipal(principalId))
            throw new Error(`Member session is not served: ${principalId}`);
          conversations.open(target);
        }
        return intake(target);
      },
      principalPaths: (principalId, room) => {
        if (principalId === options.ownerPrincipalId) {
          const { workspaceDir, downloadsDir } = conversations.open({ kind: 'common' }).paths;
          if (!downloadsDir.trim()) throw new Error('Owner downloads directory is required');
          return { workspaceDir, downloadsDir };
        }
        const target = {
          kind: 'member' as const,
          principalId,
          ...(room === undefined ? {} : { room }),
        };
        access(target);
        return conversations.open(target).paths;
      },
      completeMemberEnrollment: (selection) => {
        if (conversations.isStopping())
          return Promise.reject(new Error('Cannot enroll a member after runtime stop'));
        return surface.completeMemberEnrollment(selection);
      },
      recordHostExchange: ({ message, reply }) => {
        const person = message.id.startsWith('telegram:')
          ? principals.resolveByExternal('telegram', 'private', message.channelKey)
          : null;
        if (person?.kind !== 'member') {
          commonChat.saveOwnerMessage({
            ...message,
            ...(person ? { senderPrincipalId: person.principalId } : {}),
          });
          commonChat.saveReply({ ...reply, messageRef: message.id, author: 'host' });
        } else {
          // A member being erased gets its personal copy after the erasure, never inside it.
          if (!surface.memberRecords.deferWhileErasing(person.principalId, { message, reply }))
            writeMemberHostExchange(person.principalId, { message, reply });
          const ref = `host:management:${message.id}`;
          commonChat.saveOwnerMessage({
            ...message,
            id: ref,
            channelKey: 'management',
            senderPrincipalId: person.principalId,
          });
          commonChat.saveReply({ ...reply, messageRef: ref, author: 'host' });
        }
      },
      turnRunning: conversations.turnRunning,
      startOver: async (target) => {
        if (conversations.isStopping())
          throw new Error('Cannot start a conversation over after runtime stop');
        if (target.kind === 'member') {
          await serveMember(target.principalId);
          // An erasure retired this member's sessions, resetting them; it serves them anew when
          // it ends, so their next message already starts over.
          if (conversations.isRetired(target.principalId)) return 'started_over';
        }
        return conversations.startOver(target);
      },
      stopTurn: conversations.stopTurn,
      probeBackend: conversations.probeBackend,
      stop,
      beginStop,
      drain,
    };
  } catch (error) {
    await conversations.native.stop();
    rawStore?.close();
    await database.close();
    throw error;
  }
}
