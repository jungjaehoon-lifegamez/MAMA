import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { ConversationTarget } from '../../src/gateways/turn-contract.js';
import type { Conversation } from '../../src/runtime/conversation.js';
import { conversationKey } from '../../src/runtime/conversation-key.js';
import { createConversations, type ConversationParts } from '../../src/runtime/conversations.js';

const MEMBER = 'fixture-member';
const COMMON = 'fixture-common';
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** The registry over conversations that only record what they are asked. */
function registry(parts: Partial<ConversationParts> = {}, members: string[] = [MEMBER]) {
  const root = mkdtempSync(join(tmpdir(), 'conversations-'));
  roots.push(root);
  const events: string[] = [];
  const gates = new Map<string, Promise<void>>();
  const waiting = new Set<string>();
  const servedByCore = new Set<string>();
  const create = (target: ConversationTarget) => {
    const key = conversationKey(target);
    events.push(`create ${key}`);
    return {
      target,
      sessionKey: key,
      access: () => ({ principalId: key }),
      runTurn: async (_content: unknown, request: { sessionKey: string }) => {
        events.push(`run ${request.sessionKey}`);
        await gates.get(key);
        return { response: key };
      },
      resetSession: async (reset: string) => {
        events.push(`reset ${reset}`);
      },
      interrupt: async () => true,
      stop: async () => {
        events.push(`stop ${key}`);
      },
      delivery: {
        deliver: async (row: MailboxRow) => {
          events.push(`deliver ${row.stimulusId} to ${key}`);
        },
        onUncertain: (row: MailboxRow, reason: string) => {
          events.push(`uncertain ${row.stimulusId} ${reason} in ${key}`);
        },
      },
    } as unknown as Conversation;
  };
  const conversations = createConversations({
    commonPrincipalId: COMMON,
    roomChannels: ['-100', '-101'],
    credentialPath: (id) => join(root, id),
    roomPath: (id, room) => join(root, id, room),
    hasWaitingInput: (id) => waiting.has(id),
  });
  const principals = conversations.prepareAll(
    { create, isBlocked: () => false, reports: {}, ...parts },
    members
  );
  servedByCore.add(COMMON);
  for (const id of members) servedByCore.add(id);
  conversations.attach({
    servesPrincipal: (id: string) => servedByCore.has(id),
    servePrincipal: ({ credentialPath }: { credentialPath: string }) => {
      servedByCore.add(credentialPath.slice(root.length + 1));
    },
    unservePrincipal: (id: string) => servedByCore.delete(id),
  } as never);
  const turn = (target: ConversationTarget) =>
    conversations.native.runTurn([], { sessionKey: conversationKey(target) });
  return { root, events, gates, waiting, conversations, principals, turn };
}

const dm: ConversationTarget = { kind: 'member', principalId: MEMBER };
const room: ConversationTarget = { ...dm, room: '-100' };
const row = (stimulusId: string, principalId: string, roomChannel?: string) =>
  ({
    stimulusId,
    principalId,
    kind: 'owner_message',
    payload: { text: 'x', ...(roomChannel === undefined ? {} : { roomChannel }) },
  }) as never;

it('starts the runtime with the common conversation and each person, and no room', () => {
  const f = registry();
  expect(f.events).toEqual(['create owner:runtime', `create member:${MEMBER}:runtime`]);
  expect(f.principals.map(({ credentialPath }) => credentialPath)).toEqual([
    join(f.root, COMMON),
    join(f.root, MEMBER),
  ]);
});

it('knows which conversation of a person is running, for a call that names only the person', async () => {
  const f = registry();
  let release!: () => void;
  f.gates.set(conversationKey(room), new Promise<void>((resolve) => (release = resolve)));
  expect(f.conversations.running(MEMBER).target).toEqual(dm);
  const turn = f.turn(room);
  await vi.waitFor(() => expect(f.events).toContain(`run ${conversationKey(room)}`));
  expect(f.conversations.running(MEMBER).target).toEqual(room);
  expect(f.conversations.running(COMMON).target).toEqual({ kind: 'common' });
  release();
  await turn;
  expect(f.conversations.running(MEMBER).target).toEqual(dm);
});

it('delivers each input to the conversation it names and reports people no longer served', async () => {
  const reported: string[] = [];
  const f = registry({
    reports: {
      onUncertain: (gone, reason) => {
        reported.push(`${gone.principalId} ${reason}`);
      },
    },
  });
  await f.conversations.delivery.deliver(row('a', COMMON), {} as never);
  await f.conversations.delivery.deliver(row('b', MEMBER), {} as never);
  await f.conversations.delivery.deliver(row('c', MEMBER, '-100'), {} as never);
  expect(f.events.filter((event) => event.startsWith('deliver'))).toEqual([
    'deliver a to owner:runtime',
    `deliver b to ${conversationKey(dm)}`,
    `deliver c to ${conversationKey(room)}`,
  ]);
  await f.conversations.delivery.onUncertain!(row('d', MEMBER, '-100'), 'interrupted');
  expect(f.events.at(-1)).toBe(`uncertain d interrupted in ${conversationKey(room)}`);
  await f.conversations.delivery.onUncertain!(row('e', 'fixture-gone'), 'interrupted');
  expect(reported).toEqual(['fixture-gone interrupted']);
});

it('forwards a provider refusal and its end once, for the whole login', async () => {
  const reported: string[] = [];
  const f = registry({
    reports: {
      onRefused: (refused, refusal) => {
        reported.push(`refused ${refused.principalId} ${refusal.reason}`);
      },
      onRefusalCleared: (refusal) => {
        reported.push(`cleared ${refusal.reason}`);
      },
    },
  });
  const refusal = { reason: 'usage_limit' as const, message: 'limit', until: 2, since: 1 };
  await f.conversations.delivery.onRefused!(row('a', COMMON), refusal);
  await f.conversations.delivery.onRefusalCleared!(refusal);
  expect(reported).toEqual([`refused ${COMMON} usage_limit`, 'cleared usage_limit']);
});

it('opens only configured rooms and runs nothing for a blocked or unserved person', async () => {
  let blocked = false;
  const f = registry({ isBlocked: (id) => blocked && id === MEMBER });
  await expect(f.turn({ ...dm, room: '-999' })).rejects.toThrow('Room channel is not configured');
  await expect(f.turn({ kind: 'member', principalId: 'fixture-gone' })).rejects.toThrow(
    'not served'
  );
  blocked = true;
  await expect(f.turn(dm)).rejects.toThrow('cancelled by host');
  await expect(f.turn({ kind: 'common' })).resolves.toMatchObject({ response: 'owner:runtime' });
});

it('starts a DM over with its rooms, those kept on disk included, and refuses while busy', async () => {
  const f = registry();
  mkdirSync(join(f.root, MEMBER, '-101'), { recursive: true });
  f.waiting.add(MEMBER);
  expect(await f.conversations.startOver(dm)).toBe('busy');
  f.waiting.clear();
  expect(await f.conversations.startOver(dm)).toBe('started_over');
  const other = conversationKey({ ...dm, room: '-101' });
  expect(f.events.filter((event) => event.startsWith('reset'))).toEqual([
    `reset ${other}`,
    `reset ${conversationKey(dm)}`,
  ]);
  // A room starts over alone.
  f.events.length = 0;
  await f.conversations.startOver({ ...dm, room: '-101' });
  expect(f.events).toEqual([`reset ${other}`]);
});

it('retires every conversation of a person and builds them anew when served again', async () => {
  const f = registry();
  f.conversations.open(room);
  await f.conversations.retire(MEMBER);
  expect(f.events.filter((event) => /^(reset|stop)/.test(event))).toEqual([
    `reset ${conversationKey(room)}`,
    `reset ${conversationKey(dm)}`,
    `stop ${conversationKey(room)}`,
    `stop ${conversationKey(dm)}`,
  ]);
  expect(f.conversations.isServed(MEMBER)).toBe(false);
  expect(() => f.conversations.running(MEMBER)).toThrow('not served');
  f.events.length = 0;
  await f.conversations.serveOnLane(MEMBER);
  await f.conversations.serveOnLane(MEMBER);
  expect(f.events).toEqual([`create ${conversationKey(dm)}`]);
  f.conversations.beginStop();
  await expect(f.conversations.serveOnLane(MEMBER)).rejects.toThrow('after runtime stop');
  await expect(f.turn(dm)).rejects.toThrow('stopping');
});
