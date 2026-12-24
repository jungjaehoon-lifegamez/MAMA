/** What the common conversation, a person's DM and a room each have of their own. */
import { existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { JudgmentAccess, MemoryRecord, MemoryScopeRef } from '@jungjaehoon/mama-core';
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import { storedSourceFamilies } from '../connectors/framework/stored-index-read.js';
import { retirePersonalTurnReceipt } from '../gateways/telegram-message-ledger.js';
import type { ConversationTarget } from '../gateways/turn-contract.js';
import type { ChatSources } from '../storage/chat-sources.js';
import {
  MEMBER_CLAUDE_TMP_PARENT,
  normalizeReadPaths,
  ownerNativeDataReadPaths,
} from './backend-security.js';
import {
  readOwnerMemoryRecords,
  type ConversationHost,
  type ConversationProfile,
} from './conversation.js';
import { conversationKey } from './conversation-key.js';
import { startMemberEgressProxy } from './egress-proxy.js';
import {
  ensureMemberPaths,
  memberRoomClaudeTmpDir,
  memberRoomTmpRoot,
  otherMemberReadPaths,
} from './member-paths.js';
import {
  DM_OWNER_POLICY_NOTE,
  MEMBER_ROOM_SYSTEM_PROMPT,
  MEMBER_SYSTEM_PROMPT,
} from './member-system-prompt.js';
import { holdsOwnerRole, RULE_KINDS } from './owner-authority.js';
import type { OwnerPolicyProvider } from './owner-policy.js';
import { ownerSystemPrompt, readableSourcesLine } from './owner-system-prompt.js';
import { deliverPersonalJobResult } from './personal-jobs.js';
import { deliverPersonalNoticeResult, personalNoticePayload } from './personal-notices.js';
import { memberAgentId } from './principal-access.js';
import { createSkillTurnContext } from './skills.js';
import type { RecordOrderPort, StimulusDeliveryOptions } from './stimulus-delivery.js';

export interface ProfileHost extends ConversationHost {
  ownerPolicyProvider: OwnerPolicyProvider;
  /** The one resolution of what a conversation may read and do. */
  access(target: ConversationTarget): JudgmentAccess;
  /** The archive a conversation's messages are kept in. */
  chat(target: ConversationTarget): ChatSources;
  memberRoot?: string;
  /** Every owner location, denied to people's sessions. */
  ownerDeniedPaths: readonly string[];
  /** Orders that only the common conversation carries. */
  recordOrders: RecordOrderPort;
  upkeep?: StimulusDeliveryOptions['upkeep'];
  rerouteOwnerMessage: NonNullable<StimulusDeliveryOptions['rerouteOwnerMessage']>;
}

const ACTIVE = { status: 'active' as const };

/** Where a person's room sessions keep their backend state, across restarts (Codex threads). */
function memberRoomsRoot(memberRuntimeRoot: string): string {
  return join(memberRuntimeRoot, 'rooms');
}

/** A room session's own directory; it exists from the room's first turn. */
export function memberRoomPath(memberRuntimeRoot: string, channel: string): string {
  return join(
    memberRoomsRoot(memberRuntimeRoot),
    createHash('sha256').update(channel).digest('hex')
  );
}

export function conversationProfile(
  target: ConversationTarget,
  host: ProfileHost
): ConversationProfile {
  if (target.kind === 'common') return commonProfile(host);
  return target.room === undefined
    ? dmProfile(target.principalId, host)
    : roomProfile(target.principalId, target.room, host);
}

function commonProfile(host: ProfileHost): ConversationProfile {
  const { options, database, surface, principals } = host;
  const target = { kind: 'common' as const };
  const access = () => host.access(target);
  const records = (filter: Parameters<typeof readOwnerMemoryRecords>[2]) =>
    readOwnerMemoryRecords(database.adapter, [...access().scopes], filter);
  const facts = { deniedReadPaths: ownerNativeDataReadPaths(options), roles: [] };
  const standing = access();
  const systemPrompt = ownerSystemPrompt(
    options.backend,
    null,
    storedSourceFamilies(database.adapter, standing.connectors!, standing),
    options.wiki?.enabled ?? false,
    options.timeZone.get(),
    options.jev !== undefined
  );
  const chat = host.chat(target);
  return {
    target,
    principalId: options.ownerPrincipalId,
    agentId: options.agentId,
    backend: options.backend,
    model: options.model,
    effort: options.effort,
    paths: {
      workspaceDir: options.workspaceDir,
      downloadsDir: options.attachmentPorts?.downloadsDir ?? '',
    },
    access,
    nativeFacts: () => facts,
    nativeOptions: () => ({
      workspaceDir: options.workspaceDir,
      runtimeRoot: options.runtimeRoot,
      codexHome: options.codexHome,
      replayKeyFile: options.replayKeyFile,
      mcpConfigPath: options.mcpConfigPath,
      pluginDir: options.pluginDir,
      sandboxNetworkProxy: options.sandboxNetworkProxy,
      // The standing text is the session's system prompt: sent on a new thread and
      // re-supplied when a durable thread resumes after a restart.
      ownerSystemPrompt: systemPrompt,
      ownerPolicyProvider: host.ownerPolicyProvider,
    }),
    progress: (ref, channelId) => {
      const show = options.onCommonProgress;
      return show !== undefined &&
        /^telegram:-[1-9]\d*:\d+$/.test(ref) &&
        ref.split(':')[1] === channelId
        ? (text) => show(ref, text)
        : undefined;
    },
    sessionStart: {
      exchanges: (row) => chat.recentExchanges(row.stimulusId),
      records: () => records({ ...ACTIVE, excludeAmendments: true }),
      checkpoint: true,
    },
    lessons: {
      searches: () => [{ access: access() }],
      records: () => records({ ...ACTIVE, kind: [...RULE_KINDS] }),
      commonRules: () => false,
    },
    delivery: {
      skills: createSkillTurnContext(() => surface.skills.list(options.ownerPrincipalId)),
      ownerMessageSenderActive: (id) => {
        const person = principals.findById(id);
        return (
          person?.kind === 'member' && person.status === 'active' && holdsOwnerRole(principals, id)
        );
      },
      rerouteOwnerMessage: host.rerouteOwnerMessage,
      wikiEnabled: options.wiki?.enabled ?? false,
      formattingRoutes: options.formattingRoutes,
      onSkipped: async (row, reason) => {
        if (row.kind === 'owner_message')
          database.adapter
            .prepare('UPDATE mailbox_inputs SET last_error = ? WHERE id = ?')
            .run(reason, row.id);
        await options.onStimulusSkipped?.(row, reason);
      },
      recordOrders: host.recordOrders,
      upkeep: host.upkeep,
      onOwnerResult: options.onOwnerResult,
      onSourceResult: options.onSourceResult,
      onScheduledResult: options.onScheduledResult,
      reportStale: options.reportStale,
    },
  };
}

/** What a person's DM and rooms share: the person's identity, sign-in and common-rule reads. */
function personParts(target: ConversationTarget & { kind: 'member' }, host: ProfileHost) {
  const { options, principals } = host;
  const { principalId } = target;
  if (host.memberRoot === undefined) throw new Error('Active members require member_root');
  const root = host.memberRoot;
  const agentId = memberAgentId(principalId);
  const access = () => host.access(target);
  const initialAccess = access(); // Unknown/inactive ids fail before creating their paths.
  const roles = () =>
    principals
      .listRoles(principalId)
      .map(({ role }) => role)
      .sort();
  return {
    root,
    agentId,
    access,
    initialAccess,
    roles,
    personalPaths: ensureMemberPaths(root, principalId),
    otherPeoplesPaths: () =>
      otherMemberReadPaths(
        root,
        principalId,
        principals.listMembers().map((row) => row.principalId),
        target.room !== undefined
      ),
    principal: {
      principalId,
      agentId,
      sessionKey: conversationKey(target),
      prepareAccess: access,
    },
    native: {
      socketPath: options.socketPath,
      // Members sign in with the owner's login (2026-10-09): copy the owner's managed credential.
      codexAuthSourcePath: join(
        options.codexHome ?? join(options.runtimeRoot, '.codex'),
        'auth.json'
      ),
    },
    // No person receives the owner's endpoint; Codex's OS-level network deny has no proxy
    // observation.
    startProxy: (backend: string): Pick<ConversationProfile, 'startProxy'> =>
      backend === 'claude' && options.sandboxNetworkProxy !== undefined
        ? {
            startProxy: (facts) =>
              startMemberEgressProxy(principalId, facts.roles.includes('owner'), (event) =>
                options.outboundAttempts?.(event)
              ),
          }
        : {},
  };
}

function dmProfile(principalId: string, host: ProfileHost): ConversationProfile {
  const { options, database, surface, principals } = host;
  const target = { kind: 'member' as const, principalId };
  const person = personParts(target, host);
  const { access, personalPaths: paths } = person;
  const own =
    options.memberModels && Object.hasOwn(options.memberModels, principalId)
      ? options.memberModels[principalId]
      : undefined;
  const backend = own?.backend ?? options.backend;
  const readsOwnerRules = () => holdsOwnerRole(principals, principalId);
  const personalScopes: MemoryScopeRef[] = [{ kind: 'user', id: principalId }];
  /** The person's own records, and with the owner role the common rules. */
  const records = async (
    filter: NonNullable<Parameters<typeof readOwnerMemoryRecords>[2]>
  ): Promise<MemoryRecord[]> => {
    const found = await readOwnerMemoryRecords(database.adapter, personalScopes, filter);
    if (readsOwnerRules())
      found.push(
        ...(await readOwnerMemoryRecords(database.adapter, surface.ownerAccess.scopes, {
          ...filter,
          kind: [...RULE_KINDS],
        }))
      );
    return [...new Map(found.map((record) => [record.id, record])).values()];
  };
  const chat = host.chat(target);
  const telegram = () => {
    const port = options.memberRecordsTelegram?.();
    if (!port) throw new Error('Personal turn Telegram delivery is unavailable');
    return port;
  };
  return {
    target,
    principalId,
    agentId: person.agentId,
    backend,
    model: own?.model ?? options.model,
    effort: own?.effort ?? options.effort,
    paths,
    access,
    nativeFacts: () => ({
      deniedReadPaths: normalizeReadPaths([
        ...host.ownerDeniedPaths,
        paths.claudeConfigDir,
        memberRoomsRoot(paths.runtimeRoot),
        memberRoomTmpRoot(principalId),
        ...person.otherPeoplesPaths(),
      ]).sort(),
      roles: person.roles(),
    }),
    nativeOptions: (facts, proxy) => ({
      ...paths,
      ...person.native,
      sandboxNetworkProxy: proxy,
      principal: { ...person.principal, systemPrompt: MEMBER_SYSTEM_PROMPT, roles: facts.roles },
      // The host reads the common policy; the person's native tools still cannot read its file.
      ownerPolicyProvider: () => {
        if (!readsOwnerRules()) return { content: null, fingerprint: '', loaded: false };
        const policy = host.ownerPolicyProvider();
        // The policy is written for the common session. A DM reads it to know how the work is
        // run; told nothing, it took the common session's duties for its own (2026-10-15).
        return policy.content === null
          ? policy
          : { ...policy, content: `${DM_OWNER_POLICY_NOTE}\n\n${policy.content}` };
      },
    }),
    ...person.startProxy(backend),
    progress: (ref) => {
      const show = options.onMemberProgress;
      return show !== undefined && /^telegram:[1-9]\d*:\d+$/.test(ref) && readsOwnerRules()
        ? (text) => show(ref, principalId, text)
        : undefined;
    },
    sessionStart: {
      exchanges: (row) => chat.recentExchanges(row.stimulusId),
      records: () => records({ ...ACTIVE, excludeAmendments: true }),
      checkpoint: true,
    },
    lessons: {
      // Personal guidance is ranked on its own, so common records never take its slots.
      searches: () => {
        const common = surface.ownerAccess;
        return [
          { access: access(), input: { scopes: personalScopes } },
          readsOwnerRules()
            ? {
                access: { ...access(), readScopes: common.scopes },
                input: { scopes: common.scopes },
              }
            : {
                // Common facts and other kinds stay out of the personal guidance ranking.
                access: { ...access(), readScopes: common.defaultScopes },
                input: { scopes: common.defaultScopes, kind: 'workflow' },
              },
        ];
      },
      records: async () => {
        const found = await records({ ...ACTIVE, kind: [...RULE_KINDS] });
        if (readsOwnerRules()) return found;
        const workflows = await surface.skills.workflows(principalId);
        return [...new Map([...workflows, ...found].map((record) => [record.id, record])).values()];
      },
      commonRules: readsOwnerRules,
    },
    delivery: {
      // A DM is told where its readable sources live with its full inventory (the common
      // session's standing text says it), under its own grant and outside the session
      // fingerprint, so a session resumed across a deploy learns it too and new rows never
      // rotate it.
      skills: createSkillTurnContext(
        () => surface.skills.list(principalId),
        () => {
          const current = access();
          return readableSourcesLine(
            storedSourceFamilies(database.adapter, current.connectors ?? [], current)
          );
        }
      ),
      personalJobs: surface.personalJobs,
      personalNotices: surface.personalNotices,
      readNoticeRef: (ref) => surface.readNoticeRef(ref, access()),
      retirePersonalJobText: (key) => {
        // Receipts live in the shared ledger the gateway writes; it exists without Telegram.
        const ledger = options.messageLedger?.();
        if (!ledger) throw new Error('Personal turn receipt ledger is unavailable');
        retirePersonalTurnReceipt(ledger, key);
      },
      onScheduledResult: (row: MailboxRow, result) => {
        const ports = {
          access,
          chat,
          delivered: (key: string) => telegram().memberTextDelivered(person.initialAccess, key),
          send: (resolved: JudgmentAccess, text: string, key: string) =>
            telegram().sendMemberText(resolved, text, key),
        };
        return personalNoticePayload(row)
          ? deliverPersonalNoticeResult(row, result, {
              ...ports,
              store: surface.personalNotices,
              read: surface.readNoticeRef,
            })
          : deliverPersonalJobResult(row, result, { ...ports, store: surface.personalJobs });
      },
      onOwnerResult: options.onMemberResult,
    },
  };
}

function roomProfile(principalId: string, room: string, host: ProfileHost): ConversationProfile {
  const { options, database, principals } = host;
  const target = { kind: 'member' as const, principalId, room };
  const person = personParts(target, host);
  const { access, personalPaths } = person;
  const roomsRoot = memberRoomsRoot(personalPaths.runtimeRoot);
  const runtimeRoot = memberRoomPath(personalPaths.runtimeRoot, room);
  const paths = {
    ...ensureMemberPaths(roomsRoot, runtimeRoot.slice(roomsRoot.length + 1)),
    credentialPath: personalPaths.credentialPath,
  };
  const tmpDir = memberRoomClaudeTmpDir(principalId, room);
  const tmpRoot = memberRoomTmpRoot(principalId);
  const channels = options.roomChannels ?? [];
  // Include future configured rooms before any of them starts. Literal path denies cannot
  // express a parent minus its own subtree; snapshot existing debris as well at room creation.
  const siblings = [
    ...readdirSync(roomsRoot).map((entry) => join(roomsRoot, entry)),
    ...channels.map((channel) => memberRoomPath(personalPaths.runtimeRoot, channel)),
  ].filter((path) => path !== paths.runtimeRoot);
  const siblingTemps = [
    ...(existsSync(tmpRoot) ? readdirSync(tmpRoot).map((entry) => join(tmpRoot, entry)) : []),
    ...channels.map((channel) => memberRoomClaudeTmpDir(principalId, channel)),
  ].filter((path) => path !== tmpDir);
  const partitionRecords = (filter: Parameters<typeof readOwnerMemoryRecords>[2]) =>
    readOwnerMemoryRecords(database.adapter, [...access().scopes], filter);
  return {
    target,
    principalId,
    agentId: person.agentId,
    // A room runs the shared model, never the person's own profile.
    backend: options.backend,
    model: options.model,
    effort: options.effort,
    paths,
    access,
    nativeFacts: () => ({
      deniedReadPaths: normalizeReadPaths([
        ...host.ownerDeniedPaths,
        paths.claudeConfigDir,
        ...readdirSync(personalPaths.runtimeRoot)
          .filter((entry) => entry !== 'rooms')
          .map((entry) => join(personalPaths.runtimeRoot, entry)),
        ...siblings,
        MEMBER_CLAUDE_TMP_PARENT,
        ...siblingTemps,
        ...person.otherPeoplesPaths(),
      ]).sort(),
      roles: person.roles(),
    }),
    nativeOptions: (facts, proxy) => ({
      ...paths,
      ...person.native,
      sandboxNetworkProxy: proxy,
      principal: {
        ...person.principal,
        systemPrompt: MEMBER_ROOM_SYSTEM_PROMPT,
        roles: facts.roles,
        tmpDir,
        scopeFingerprint: () => JSON.stringify(access()),
      },
      // A room reads the policy only in the common channel, where it may change it.
      ownerPolicyProvider: () =>
        room === options.commonChannelId
          ? host.ownerPolicyProvider()
          : { content: null, fingerprint: '', loaded: false },
    }),
    ...person.startProxy(options.backend),
    // A room holds no personal records: no exchanges, checkpoint or skill inventory, and guidance
    // only from its granted partitions.
    sessionStart: {
      exchanges: () => [],
      records: () => partitionRecords({ ...ACTIVE, excludeAmendments: true }),
      checkpoint: false,
    },
    lessons: {
      searches: () => {
        const current = access();
        return current.scopes.length === 0
          ? []
          : [{ access: current, input: { scopes: [...current.scopes] } }];
      },
      records: () => partitionRecords({ ...ACTIVE, kind: [...RULE_KINDS] }),
      commonRules: () => false,
    },
    delivery: {
      ownerMessageSenderActive: (id) =>
        id === principalId && principals.findById(id)?.status === 'active',
      onOwnerResult: options.onMemberResult,
    },
  };
}
