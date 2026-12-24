import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOwnerRuntime } from '../../src/runtime/owner-runtime.js';
import { startConnectorRuntime } from '../../src/runtime/connectors.js';
import type { IConnector, NormalizedItem } from '../../src/connectors/framework/types.js';
import type { W1Config } from '../../src/runtime/config.js';
import {
  bootDaemon,
  type DaemonGateway,
  type DaemonLogger,
} from '../../src/cli/commands/daemon.js';
import type { OwnerRuntime } from '../../src/runtime/owner-runtime.js';
import type { TurnIntake, OwnerMessageInput } from '../../src/gateways/turn-contract.js';
import { fixtureModel } from '../helpers/fixture-model.js';

const roots: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function config(root: string): W1Config {
  // The bot token comes from the environment the daemon's start.sh sources, never from config.yaml.
  vi.stubEnv('MAMA_TELEGRAM_TOKEN', 'fixture-token');
  return {
    version: 1,
    agent: {
      backend: 'codex',
      model: 'fixture-model',
      effort: 'medium',
      max_turns: 20,
      timeout: 1_000,
      run_token_budget: 100,
      codex_thread_token_cap: 150_000,
    },
    database: { path: join(root, 'memory.db') },
    logging: { level: 'info', file: join(root, 'daemon.log') },
    telegram: {
      enabled: true,
      owner_chat_id: 'chat',
      allowed_chats: ['chat'],
      owner_user_ids: ['owner'],
      polling: false,
    },
  };
}

function fixtureConnector(items: readonly NormalizedItem[]): IConnector {
  return {
    name: items[0]?.source ?? 'fixture',
    type: 'api',
    init: vi.fn(async () => {}),
    dispose: vi.fn(async () => {}),
    healthCheck: vi.fn(async () => ({
      healthy: true,
      lastPollTime: null,
      lastPollCount: 0,
    })),
    getAuthRequirements: vi.fn(() => []),
    authenticate: vi.fn(async () => true),
    poll: vi.fn(async () => [...items]),
  };
}

describe('W1 owner question integration', () => {
  it('stores source, mailbox, model, tool and work evidence before one Telegram delivery', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mama-w1-owner-q1-'));
    roots.push(root);
    const mamaRoot = join(root, 'mama');
    mkdirSync(mamaRoot, { recursive: true });
    writeFileSync(
      join(mamaRoot, 'connectors.json'),
      JSON.stringify({
        slack: {
          enabled: true,
          pollIntervalMinutes: 60,
          channels: { 'channel-key': { role: 'hub' } },
          auth: { type: 'none' },
        },
      }),
      { encoding: 'utf8' }
    );
    const now = Date.now();
    const item: NormalizedItem = {
      source: 'slack',
      sourceId: 'source-1',
      sourceEntityId: 'entity-1',
      channel: 'channel-key',
      author: 'actor-key',
      content: 'A work update with an assignee and review evidence.',
      timestamp: new Date(now - 1_000),
      observedAt: now,
      type: 'message',
    };
    const secondItem: NormalizedItem = {
      ...item,
      sourceId: 'source-2',
      sourceEntityId: 'entity-2',
      content: 'A second work update with a review decision.',
      timestamp: new Date(now - 500),
    };
    const actionNames: string[] = [];
    const responses: Array<{ sourceRef: string; response: string }> = [];
    let owner: OwnerRuntime | undefined;
    let gatewayIntake: TurnIntake | undefined;
    let sourceObservationRefs: string[] = [];

    const model = fixtureModel('codex', async ({ text, options }) => {
      let calls = 0;
      const call = async <T>(name: string, input: unknown): Promise<T> => {
        const result = await options!.hostToolBridge!.execute({
          callId: `fixture-${options!.nativeInputId}-${++calls}`,
          name,
          input,
        });
        const parsed = JSON.parse(result.content) as { success: boolean; data: T };
        if (!parsed.success) throw new Error(`fixture ${name} failed: ${result.content}`);
        actionNames.push(name);
        return parsed.data;
      };
      if (text.includes('[delta_record]')) {
        // The record order lists the batch's observations; source.read takes them without a source.
        const listed = text.split('\n').find((line) => line.startsWith('observations: '));
        if (!listed) throw new Error('fixture record order omitted its observations');
        sourceObservationRefs = listed.slice('observations: '.length).split(', ');
        for (const observationRef of sourceObservationRefs)
          await call('source.read', { observationRefs: [observationRef] });
        await call('work.create', {
          topic: 'work topic',
          summary: 'record the current work',
          sourceRefs: sourceObservationRefs,
          links: sourceObservationRefs.map((observationRef) => ({
            relation: 'derived_from',
            target: { kind: 'observation', id: observationRef },
          })),
          set: { title: 'current work', assignee: 'assignee-key', roles: [] },
        });
        return `Source delta read ${sourceObservationRefs.length} observations.`;
      }
      if (text.includes('owner question')) {
        await call('work.list', { limit: 20 });
        return 'Current work is assigned with source evidence.';
      }
      return 'source delta acknowledged';
    });

    const logger: DaemonLogger = { info: vi.fn(), error: vi.fn() };
    const gateway: DaemonGateway & { receive(input: OwnerMessageInput): void } = {
      start: vi.fn(async () => {}),
      stop: vi.fn(async () => {}),
      deliverResponse: vi.fn(async (sourceRef, response) => {
        responses.push({ sourceRef, response });
      }),
      sendFile: vi.fn(async () => ({ sentAs: 'document' as const, size: 0 })),
      receive: (input) => {
        gatewayIntake!.acceptOwnerMessage(input);
      },
    };
    const daemon = await bootDaemon({
      home: root,
      configPath: join(mamaRoot, 'config.yaml'),
      config: config(mamaRoot),
      logger,
      dependencies: {
        createOwnerRuntime: async (options) => {
          owner = await createOwnerRuntime({
            ...options,
            createAgent: () => model,
            embedder: { embed: async () => new Float32Array(1024).fill(0.25) },
          });
          return owner;
        },
        startConnectorRuntime: async (options) =>
          startConnectorRuntime({
            ...options,
            loadConnector: async () => fixtureConnector([item, secondItem]),
          }),
        createViewerServer: () =>
          ({
            port: 0,
            server: null,
            start: async () => {},
            stop: async () => {},
          }) as never,
        createTelegramGateway: (options) => {
          gatewayIntake = options.intake;
          return gateway;
        },
      },
    });

    gateway.receive({
      id: 'telegram:chat:message-1',
      channelKey: 'chat',
      occurredAt: now,
      text: 'owner question',
    });

    await vi.waitFor(() => expect(responses).toHaveLength(1));
    // The record order may run after the owner's answer: owner messages go first.
    await vi.waitFor(() => expect(actionNames).toContain('work.create'));
    expect(actionNames).toContain('work.list');
    expect(actionNames.filter((name) => name === 'source.read')).toHaveLength(2);
    expect(actionNames).toContain('work.create');
    expect(responses[0]).toMatchObject({ sourceRef: 'telegram:chat:message-1' });
    expect(responses[0]?.response).toContain('source evidence');
    const logLines = (logger.info as ReturnType<typeof vi.fn>).mock.calls.map(
      ([line]) => line as string
    );
    expect(logLines.some((line) => line.includes('stimulus accepted kind=source_delta'))).toBe(
      true
    );
    expect(logLines.some((line) => line.includes('stimulus accepted kind=owner_message'))).toBe(
      true
    );
    expect(logLines.some((line) => line.includes('stimulus delivered kind=owner_message'))).toBe(
      true
    );
    expect(
      logLines.every((line) => !line.includes(item.content) && !line.includes('owner question'))
    ).toBe(true);

    const database = owner!.database.adapter;
    // The source delta, the record order it left and the owner question.
    expect(
      database
        .prepare('SELECT kind, COUNT(*) AS count FROM mailbox_inputs GROUP BY kind ORDER BY kind')
        .all()
    ).toEqual([
      { kind: 'owner_message', count: 1 },
      { kind: 'scheduled', count: 1 },
      { kind: 'source_delta', count: 1 },
    ]);
    expect(database.prepare('SELECT COUNT(*) AS count FROM model_runs').get()).toEqual({
      count: 3,
    });
    // Two reads and the write in the record order, the ledger read in the answer; lesson recall
    // searches and the session-start checkpoint read are host operations.
    expect(
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM tool_traces WHERE tool_name NOT IN ('memory.search', 'memory.checkpoint.list')"
        )
        .get()
    ).toEqual({ count: 4 });
    expect(database.prepare('SELECT COUNT(*) AS count FROM commitments').get()).toEqual({
      count: 1,
    });
    expect(
      database
        .prepare('SELECT content FROM connector_event_index WHERE source_id = ?')
        .get('source-1')
    ).toEqual({ content: item.content });
    expect(
      database
        .prepare('SELECT content FROM connector_event_index WHERE source_id = ?')
        .get('source-2')
    ).toEqual({ content: secondItem.content });
    expect(
      database
        .prepare('SELECT status FROM mailbox_inputs WHERE stimulus_id = ?')
        .get('telegram:chat:message-1')
    ).toEqual({ status: 'acked' });

    await daemon.stop();
  });
});
