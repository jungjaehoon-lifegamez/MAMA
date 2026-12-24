/**
 * The keys native sessions are stored under, and the only place they are built or read. Stored
 * sessions and Codex threads are found by these strings, so they never change.
 */
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { ConversationTarget } from '../gateways/turn-contract.js';

export const OWNER_RUNTIME_SESSION_KEY = 'owner:runtime';
export const OWNER_REPLAY_SESSION_KEY = 'owner:replay';
/** The session a backend probe runs in; never a conversation's. */
export const OWNER_PROBE_SESSION_KEY = 'owner:probe';

const ROOM = 'room:telegram:';

/** The key a conversation's own turns run under. */
export function conversationKey(target: ConversationTarget): string {
  if (target.kind === 'common') return OWNER_RUNTIME_SESSION_KEY;
  return target.room === undefined
    ? `member:${target.principalId}:runtime`
    : `member:${target.principalId}:${ROOM}${target.room}`;
}

/** A personal job's or notice's own context, in the person's conversation and reset around it. */
export function personalRunKey(principalId: string, run: 'job' | 'notice', id: string): string {
  return `member:${principalId}:${run}:${id}`;
}

export interface SessionRun {
  /** The conversation whose native session holds this key. */
  target: ConversationTarget;
  run: 'conversation' | 'replay' | 'probe' | 'job' | 'notice';
}

/** Which conversation a key belongs to, and which of its runs. */
export function sessionRun(key: string): SessionRun {
  if (key === OWNER_RUNTIME_SESSION_KEY) return { target: { kind: 'common' }, run: 'conversation' };
  if (key === OWNER_REPLAY_SESSION_KEY) return { target: { kind: 'common' }, run: 'replay' };
  if (key === OWNER_PROBE_SESSION_KEY) return { target: { kind: 'common' }, run: 'probe' };
  // A principal id is one safe path component (member-paths.ts), so it holds no colon.
  const [, principalId, rest] = /^member:([^:]+):(.+)$/s.exec(key) ?? [];
  if (principalId !== undefined && rest !== undefined) {
    const target = { kind: 'member' as const, principalId };
    if (rest === 'runtime') return { target, run: 'conversation' };
    if (rest.startsWith(ROOM) && rest.length > ROOM.length)
      return { target: { ...target, room: rest.slice(ROOM.length) }, run: 'conversation' };
    for (const run of ['job', 'notice'] as const)
      if (rest.startsWith(`${run}:`)) return { target, run };
  }
  throw new Error(`Unknown conversation session key: ${key}`);
}

/** The conversation an accepted input runs in; a group message names its room in its payload. */
export function inputTarget(
  row: Pick<MailboxRow, 'kind' | 'principalId' | 'payload'>,
  commonPrincipalId: string
): ConversationTarget {
  if (row.principalId === commonPrincipalId) return { kind: 'common' };
  const payload = row.payload;
  const room =
    row.kind === 'owner_message' &&
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload)
      ? payload.roomChannel
      : undefined;
  return {
    kind: 'member',
    principalId: row.principalId,
    ...(typeof room === 'string' ? { room } : {}),
  };
}
