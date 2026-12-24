/**
 * Which conversation may call which action, and which results are quoted as external text, read
 * from the running product with everything it can be configured with. A change to how rights are
 * kept must leave the recorded table as it is; a new action adds its own row.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrincipalRepository } from '@jungjaehoon/mama-core';
import type { ConversationTarget } from '../../src/gateways/turn-contract.js';
import { conversationKey } from '../../src/runtime/conversation-key.js';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import { createOwnerRuntime } from '../../src/runtime/owner-runtime.js';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';
import { fixtureModel } from '../helpers/fixture-model.js';

const roots: string[] = [];
let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  stop = undefined;
  vi.unstubAllEnvs();
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function directory(name: string): string {
  const path = realpathSync(mkdtempSync(join(tmpdir(), name)));
  roots.push(path);
  return path;
}

it('gives each conversation the recorded actions and quotes the recorded results', async () => {
  const home = directory('rights-home-');
  const databasePath = join(home, 'state.db');
  vi.stubEnv('HOME', home);
  vi.stubEnv('MAMA_DB_PATH', databasePath);
  vi.stubEnv('MAMA_FORCE_TIER_3', 'true');
  const seed = await openCoreDatabase({ path: databasePath });
  const people = createPrincipalRepository(seed.adapter);
  people.ensureOwner({
    principalId: 'owner',
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-owner',
    now: 1,
  });
  const register = (externalId: string) =>
    people.registerMember({ connector: 'telegram', namespace: 'private', externalId, now: 2 });
  const manager = register('fixture-manager');
  people.grantRole({ principalId: manager, role: 'owner', now: 2 });
  const member = register('fixture-member');
  await seed.close();

  const quoted = new Map<string, boolean>();
  const runtime = await createOwnerRuntime({
    backend: 'codex',
    model: 'fixture',
    databasePath,
    rawPath: join(home, 'raw'),
    socketPath: join(home, 'socket'),
    credentialPath: join(home, 'runtime', 'credential'),
    runtimeRoot: home,
    workspaceDir: join(home, 'workspace'),
    memberRoot: directory('rights-members-'),
    ownerPrincipalId: 'owner',
    commonChannelId: '-100',
    roomChannels: ['-100', '-200'],
    agentId: 'owner-agent',
    scopes: [],
    timeZone: createTimeZoneSetting('UTC'),
    timeout: 1_000,
    maxTurns: 5,
    attachmentPorts: { telegram: () => null, slack: () => null, discord: () => null } as never,
    driveDelivery: {
      stagingDir: join(home, 'outgoing'),
      delivery: { folder: 'folder_test_0123456789', readers: [{ domain: 'example.test' }] },
    } as never,
    jev: { keyFile: join(home, 'jev-key'), vocabFile: join(home, 'jev-vocab') },
    memberEnrollment: { requestSelection: async () => {} },
    createAgent: () =>
      fixtureModel('codex', async ({ options }) => {
        // Refused before it runs: the answer's shape is all that is read.
        for (const { name } of runtime.surface.catalog.list()) {
          const { content } = await options!.hostToolBridge!.execute({
            callId: `fixture-${name}`,
            name,
            input: 'not an input object',
          });
          const { success, error } = JSON.parse(content) as { success: boolean; error: unknown };
          expect(success).toBe(false);
          quoted.set(name, typeof error === 'string' && error.includes(`source=${name}>>>`));
        }
        return 'fixture answer';
      }),
  });
  stop = () => runtime.stop();
  await runtime.conversations.native.runTurn([{ type: 'text', text: 'fixture' }], {
    sessionKey: conversationKey({ kind: 'common' }),
  } as never);

  const conversations: Array<[string, ConversationTarget]> = [
    ['common', { kind: 'common' }],
    ['owner_dm', { kind: 'member', principalId: manager }],
    ['member_dm', { kind: 'member', principalId: member }],
    ['common_room', { kind: 'member', principalId: member, room: '-100' }],
    ['room', { kind: 'member', principalId: member, room: '-200' }],
  ];
  const granted = conversations.map(
    ([name, target]) => [name, runtime.conversations.open(target).access().actions] as const
  );
  // An owner's room is any member's room.
  expect(
    runtime.conversations.open({ kind: 'member', principalId: manager, room: '-200' }).access()
      .actions
  ).toEqual(granted.at(-1)![1]);
  const table = runtime.surface.catalog
    .list()
    .map(
      ({ name }) =>
        `${name}: ${granted
          .filter(([, actions]) => actions!.includes(name))
          .map(([conversation]) => conversation)
          .join(' ')}${quoted.get(name) ? ' | quoted' : ''}`
    )
    .sort();
  await expect(`${table.join('\n')}\n`).toMatchFileSnapshot(
    '../fixtures/conversations/action-rights.snap'
  );
});
