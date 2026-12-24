/**
 * A conversation: one native session and the delivery of its turns, built the same way for the
 * common conversation, a person's DM and a room. What differs is the kind's profile
 * (conversation-profiles.ts); which one runs is the registry's to know (conversations.ts).
 */
import { randomUUID } from 'node:crypto';
import {
  beginModelRun,
  commitModelRun,
  failModelRun,
  isErasedRecord,
  readMemoryRecordsInScopes,
  type ActionContext,
  type JudgmentAccess,
  type MemoryRecord,
  type MemoryScopeRef,
  type PrincipalRepository,
} from '@jungjaehoon/mama-core';
import type { NativeModelRunPort } from '@jungjaehoon/mama-core/runtime/native-turn';
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { ConversationTarget } from '../gateways/turn-contract.js';
import type { ActionSurface } from './action-surface.js';
import type { RuntimeBackend, RuntimeEffort } from './config.js';
import type { CoreDatabase } from './core-db.js';
import type { EgressProxy } from './egress-proxy.js';
import { conversationKey, sessionRun } from './conversation-key.js';
import { guidanceInSearchOrder } from './guidance.js';
import {
  createNativeSession,
  type NativeSession,
  type NativeSessionOptions,
} from './native-session.js';
import { ownerRuleIds } from './owner-authority.js';
import type { OwnerRuntimeOptions } from './owner-runtime.js';
import { readSessionStartInput } from './session-start-context.js';
import {
  createStimulusDelivery,
  type ReplayClockDelivery,
  type StimulusDeliveryOptions,
  type TurnLesson,
} from './stimulus-delivery.js';
import { runWithProgress } from './telegram-progress.js';
import type { SessionStartExchange } from './turn-orders.js';
import type { SerialTurnChain } from './turn-chain.js';

/** The parts every conversation of a runtime is built from. */
export interface ConversationHost {
  options: OwnerRuntimeOptions;
  database: CoreDatabase;
  surface: ActionSurface;
  principals: PrincipalRepository;
  turnChain(principalId: string): SerialTurnChain;
  readResult: NonNullable<StimulusDeliveryOptions['readResult']>;
}

/** Facts a running native session was started with; a change starts it anew before a turn. */
export interface NativeFacts {
  deniedReadPaths: string[];
  roles: string[];
}

/** What one kind of conversation has of its own. */
export interface ConversationProfile {
  target: ConversationTarget;
  principalId: string;
  agentId: string;
  backend: RuntimeBackend;
  model: string;
  effort?: RuntimeEffort;
  paths: { workspaceDir: string; downloadsDir: string };
  /** Resolved again at each use, so a changed grant or status holds from the next call. */
  access(): JudgmentAccess;
  /** Read again before each turn. */
  nativeFacts(): NativeFacts;
  /** Paths, prompt and policy, principal and limits of its own. */
  nativeOptions(
    facts: NativeFacts,
    proxy: EgressProxy | undefined
  ): Omit<Partial<NativeSessionOptions>, 'actionSurface' | 'createAgent'> &
    Pick<NativeSessionOptions, 'workspaceDir' | 'runtimeRoot'>;
  /** The sandbox proxy of this conversation alone, started at its first turn. */
  startProxy?(facts: NativeFacts): Promise<EgressProxy>;
  /** Where a chat message's progress is shown, if anywhere. */
  progress?(sourceRef: string, channelId?: string): ((text: string) => Promise<void>) | undefined;
  sessionStart: {
    exchanges(row: MailboxRow): readonly SessionStartExchange[];
    records(): Promise<readonly MemoryRecord[]>;
    /** The latest checkpoint in this conversation's access; a room has none. */
    checkpoint: boolean;
  };
  lessons: {
    /** One ranking per search, in order: retrieval_score is rank within one search. */
    searches(): ReadonlyArray<{ access: JudgmentAccess; input?: Record<string, unknown> }>;
    records(): Promise<readonly MemoryRecord[]>;
    /** Whether the common owner rules join the person's own. */
    commonRules(): boolean;
  };
  /** Where results go, and the inputs only this kind takes. */
  delivery: Omit<
    StimulusDeliveryOptions,
    'backend' | 'timeZone' | 'target' | 'turnChain' | 'lessons' | 'sessionStart' | 'readResult'
  >;
}

export interface Conversation extends Pick<
  NativeSession,
  'callAction' | 'resetSession' | 'interrupt' | 'steer' | 'stop'
> {
  readonly target: ConversationTarget;
  readonly sessionKey: string;
  readonly backend: RuntimeBackend;
  readonly paths: ConversationProfile['paths'];
  readonly delivery: ReplayClockDelivery;
  access(): JudgmentAccess;
  deniedReadPaths(): readonly string[];
  runTurn: NativeSession['runTurn'];
  /** The message its running turn answers, for a call that names only its person. */
  turnFacts(): ActionContext['session'];
}

export async function readOwnerMemoryRecords(
  adapter: Parameters<typeof readMemoryRecordsInScopes>[0],
  scopes: readonly MemoryScopeRef[],
  options: Parameters<typeof readMemoryRecordsInScopes>[2] = {}
): Promise<MemoryRecord[]> {
  const records = await readMemoryRecordsInScopes(adapter, scopes, options);
  return records.filter((record): record is MemoryRecord => !isErasedRecord(record));
}

export function runtimeModelRun(
  profile: Pick<ConversationProfile, 'model' | 'backend' | 'agentId'>,
  adapter: Parameters<typeof beginModelRun>[0]
): NativeModelRunPort {
  return {
    begin: async (request, cliSessionId) => {
      const current = request as
        | (typeof request & {
            access?: JudgmentAccess;
            sourceMessageRef?: string;
            parentModelRunId?: string | null;
          })
        | undefined;
      const record = beginModelRun(adapter, {
        model_id: profile.model,
        model_provider: profile.backend,
        agent_id: profile.agentId,
        instance_id: current?.channelId ?? null,
        parent_model_run_id: current?.parentModelRunId ?? null,
        input_refs: {
          principalId: current?.access?.principalId ?? null,
          sessionKey: current?.sessionKey ?? null,
          cliSessionId,
          nativeInputId: current?.nativeInputId ?? null,
          sourceMessageRef: current?.sourceMessageRef ?? null,
        },
      });
      return record.model_run_id;
    },
    commit: async (modelRunId, summary, tokenCount, usage) => {
      commitModelRun(adapter, modelRunId, summary, tokenCount, usage);
    },
    fail: async (modelRunId, summary, tokenCount, usage) => {
      failModelRun(adapter, modelRunId, summary, tokenCount, usage);
    },
  };
}

function searchHitIds(data: unknown): string[] {
  const results = (data as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  return results.flatMap((row) =>
    row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string'
      ? [(row as { id: string }).id]
      : []
  );
}

/** Build a conversation's native session and delivery from its profile. */
export function createConversation(
  profile: ConversationProfile,
  host: ConversationHost
): Conversation {
  const { options, database, surface } = host;
  const { target, principalId } = profile;
  const sessionKey = conversationKey(target);

  /**
   * The corrections memory.search ranks highest for the turn's text, active ones only, read in
   * full. Guidance is a few dozen records among hundreds of work records, so a search reads deep
   * and keeps guidance in its order. Lessons rank on the turn's own text; records a link reaches
   * are for the agent to weigh.
   */
  const lessons = async (text: string): Promise<TurnLesson[]> => {
    const hits = new Set<string>();
    for (const search of profile.lessons.searches()) {
      const found = await surface.hostToolCall(
        'memory.search',
        { query: text.slice(0, 2_000), limit: 40, includeRelated: false, ...search.input },
        `turn-lessons:${randomUUID()}`,
        { access: search.access }
      );
      // The turn goes on with what the other searches found.
      if (found.status === 'completed') for (const id of searchHitIds(found.data)) hits.add(id);
      else options.onLessonSearchFailed?.(`memory.search ${found.status}`);
    }
    if (hits.size === 0) return [];
    const hitIds = [...hits];
    const common = profile.lessons.commonRules()
      ? ownerRuleIds(database.adapter, hitIds, options.ownerPrincipalId)
      : new Set<string>();
    // Ten in search order: the session filter drops lessons already shown and keeps three.
    return guidanceInSearchOrder(
      hitIds,
      await profile.lessons.records(),
      10,
      new Set([...ownerRuleIds(database.adapter, hitIds, principalId), ...common]),
      surface.skills.workflowScopes(principalId)
    ).map((lesson) => (common.has(lesson.id) ? { ...lesson, commonOwnerRule: true } : lesson));
  };

  const latestCheckpoint = async () => {
    const listed = await surface.hostToolCall(
      'memory.checkpoint.list',
      { limit: 1 },
      `session-start:${randomUUID()}`,
      { access: profile.access() }
    );
    if (listed.status !== 'completed')
      throw new Error(
        `memory.checkpoint.list ${listed.status}: ${listed.error.code} ${listed.error.message}`
      );
    const [latest] = (
      listed.data as {
        checkpoints: Array<{ summary?: string; next_steps?: string; timestamp?: number }>;
      }
    ).checkpoints;
    return latest?.summary && typeof latest.timestamp === 'number'
      ? {
          summary: latest.summary,
          nextSteps: latest.next_steps ?? '',
          createdAt: latest.timestamp,
        }
      : null;
  };

  const delivery = createStimulusDelivery({
    ...profile.delivery,
    backend: profile.backend,
    timeZone: options.timeZone,
    target,
    turnChain: host.turnChain(principalId),
    commonChannelId: options.commonChannelId,
    commonPrincipalId: options.ownerPrincipalId,
    principalRoles: (id) => host.principals.listRoles(id).map(({ role }) => role),
    principalDisplayName: (id) => host.principals.findById(id)?.displayName,
    readResult: host.readResult,
    lessons,
    sessionStart: (row) => {
      profile.access(); // A person no longer active starts no session.
      return readSessionStartInput({
        exchanges: profile.sessionStart.exchanges(row),
        records: () => profile.sessionStart.records(),
        checkpoint: async () => (profile.sessionStart.checkpoint ? await latestCheckpoint() : null),
        now: Date.now(),
      });
    },
    onDelivered: options.onStimulusDelivered,
    onFailed: options.onStimulusFailed,
    onUncertain: options.onStimulusUncertain,
    onDead: options.onStimulusDead,
    closeUncertain: options.closeUncertain,
  });

  let facts = profile.nativeFacts();
  let proxy: EgressProxy | undefined;
  const { createAgent } = options;
  const create = (): NativeSession =>
    createNativeSession({
      backend: profile.backend,
      model: profile.model,
      effort: profile.effort,
      toolsRoot: options.toolsRoot,
      actionSurface: surface,
      deniedReadPaths: facts.deniedReadPaths,
      mcpServerPath: options.mcpServerPath,
      autonomousWebFetch: options.autonomousWebFetch,
      timeout: options.timeout,
      maxTurnMs: options.maxTurnMs,
      maxTurns: options.maxTurns,
      runTokenBudget: options.runTokenBudget,
      codexThreadTokenCap: options.codexThreadTokenCap,
      codexSandbox: options.codexSandbox,
      modelRun: runtimeModelRun(profile, database.adapter),
      replaySourceEndMs: () => delivery.getReplaySourceEndMs(),
      ...(createAgent === undefined
        ? {}
        : { createAgent: (driver) => createAgent(driver, target) }),
      ...profile.nativeOptions(facts, proxy),
    });
  let native = create();

  const refresh = async (): Promise<void> => {
    const next = profile.nativeFacts();
    const rolesChanged = JSON.stringify(next.roles) !== JSON.stringify(facts.roles);
    if (
      rolesChanged ||
      JSON.stringify(next.deniedReadPaths) !== JSON.stringify(facts.deniedReadPaths)
    ) {
      // New member paths and archives finish exclusively between turns, so this session's read
      // denies are refreshed before its next process runs.
      await native.resetSession(sessionKey);
      await native.stop();
      if (rolesChanged) {
        await proxy?.close();
        proxy = undefined;
      }
      facts = next;
      native = create();
    }
    // Bind only when the sandbox starts executing this conversation.
    if (profile.startProxy !== undefined && proxy === undefined) {
      proxy = await profile.startProxy(facts);
      await native.stop();
      native = create();
    }
  };

  let running: Parameters<NativeSession['runTurn']>[1];
  return {
    target,
    sessionKey,
    backend: profile.backend,
    paths: profile.paths,
    delivery,
    access: () => profile.access(),
    deniedReadPaths: () => profile.nativeFacts().deniedReadPaths,
    turnFacts: () =>
      running && {
        sourceMessageRef: running.sourceMessageRef,
        sourceRefs: running.sourceRefs,
        channelId: running.channelId,
      },
    callAction: (call, caller) => native.callAction(call, caller),
    resetSession: (key) => native.resetSession(key),
    interrupt: (key) => native.interrupt(key),
    steer: (content, receipt, key) => native.steer(content, receipt, key),
    stop: async () => {
      try {
        await native.stop();
      } finally {
        await proxy?.close();
      }
    },
    runTurn: async (content, request) => {
      await refresh();
      const key = request?.sessionKey ?? sessionKey;
      const { run } = sessionRun(key);
      const stateless = run === 'job' || run === 'notice';
      if (stateless) await native.resetSession(key); // Includes an orphan context left by a process crash.
      const show =
        request?.source === 'owner_message' &&
        key === sessionKey &&
        request.replaySourceEndMs === undefined &&
        request.sourceMessageRef !== undefined
          ? profile.progress?.(request.sourceMessageRef, request.channelId)
          : undefined;
      try {
        running = request;
        return await (show === undefined
          ? native.runTurn(content, request)
          : runWithProgress(
              request!,
              show,
              (updated) => native.runTurn(content, updated),
              options.progressText
            ));
      } finally {
        running = undefined;
        if (stateless) await native.resetSession(key);
      }
    },
  };
}
