/**
 * Which records a consumer that reads current memory only gets, from each of the five reads. A
 * record is current while its status is active and nothing replaced it; the host can state, per
 * call, that a read is one of history.
 */
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { coreActionRegistrations, createCatalog } from '../../src/api/catalog.js';
import { createDispatcher } from '../../src/api/dispatch.js';
import { ensureMemoryScope, getAdapter } from '../../src/db-manager.js';
import { createKnowledge } from '../../src/knowledge/index.js';
import type { MemoryScopeRef } from '../../src/memory/types.js';
import { cleanupTestDB, initTestDB } from '../helpers/test-utils.js';

const SCOPE: MemoryScopeRef = { kind: 'project', id: 'current-test' };
const ACCESS = {
  principalId: 'principal-current',
  agentId: 'agent-current',
  scopes: [SCOPE],
  actions: [
    'memory.search',
    'memory.read:record',
    'memory.read:provenance',
    'memory.read:timeline',
    'graph.query',
  ],
};
/** Every status the schema allows, and what replaced the record. */
const RECORDS: Array<[id: string, status: string | null, supersededBy: string | null]> = [
  ['live', 'active', null],
  ['no_status', null, null],
  ['replaced', 'superseded', 'live'],
  ['pointer_only', 'active', 'live'],
  ['stale', 'stale', null],
  ['contradicted', 'contradicted', null],
];
const CURRENT = ['live', 'no_status'];
const NOT_CURRENT = ['replaced', 'pointer_only', 'stale', 'contradicted'];

describe('current memory reads', () => {
  let dbPath = '';
  const readers: Record<
    'current' | 'plain',
    (action: string, input: object, history?: boolean) => Promise<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  > = {} as never;

  beforeAll(async () => {
    vi.stubEnv('MAMA_FORCE_TIER_3', 'true');
    dbPath = await initTestDB('current-memory');
    const db = getAdapter();
    const scopeId = ensureMemoryScope(db, SCOPE.kind, SCOPE.id);
    RECORDS.forEach(([id, status, supersededBy], index) => {
      db.prepare(
        `INSERT INTO decisions (id, topic, decision, summary, reasoning, confidence, created_at,
           updated_at, kind, status, superseded_by, supersedes, refined_from)
         VALUES (?, 'fixture/item', ?, ?, '', 0.8, ?, ?, 'fact', ?, ?, ?, ?)`
      ).run(
        id,
        `Fixture statement ${id}`,
        `Fixture statement ${id}`,
        1_000 + index,
        1_000 + index,
        status,
        supersededBy,
        id === 'live' ? 'replaced' : null,
        id === 'live' ? JSON.stringify(['replaced', 'no_status']) : null
      );
      db.prepare('INSERT INTO memory_scope_bindings (memory_id, scope_id) VALUES (?, ?)').run(
        id,
        scopeId
      );
      if (id === 'live') return;
      db.prepare(
        `INSERT INTO twin_edges (edge_id, edge_type, subject_kind, subject_id, object_kind, object_id,
           confidence, source, reason_text, content_hash, created_at)
         VALUES (?, 'builds_on', 'memory', 'live', 'memory', ?, 1, 'agent', 'fixture', ?, ?)`
      ).run(`edge_${id}`, id, createHash('sha256').update(id).digest(), 2_000);
    });
    const knowledge = createKnowledge({ adapter: db, embedder: null });
    for (const kind of ['current', 'plain'] as const) {
      const dispatch = createDispatcher(
        createCatalog(
          coreActionRegistrations(knowledge, db, { currentMemoryOnly: kind === 'current' })
        )
      );
      readers[kind] = async (action, input, history) => {
        const result = await dispatch(
          { action, input },
          { access: ACCESS, ...(history ? { memoryHistory: true } : {}) }
        );
        if (result.status !== 'completed') throw new Error(JSON.stringify(result.error));
        return result.data;
      };
    }
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await cleanupTestDB(dbPath);
  });

  const ids = (rows: Array<{ id: string }>) => rows.map(({ id }) => id).sort();
  const refs = (page: { nodes: Array<{ ref: { id: string } }> }) =>
    ids(page.nodes.map(({ ref }) => ref));

  it('searches and lists current records, without links or pointers to the others', async () => {
    for (const input of [{ query: 'Fixture statement', limit: 20 }, { topicPrefix: 'fixture/' }]) {
      const page = await readers.current('memory.search', input);
      expect(ids(page.results)).toEqual(CURRENT.toSorted());
      const live = page.results.find(({ id }: { id: string }) => id === 'live');
      expect(live.supersedes).toBeUndefined();
      expect(JSON.stringify(live.links ?? [])).not.toMatch(NOT_CURRENT.join('|'));
      expect(live.details ?? live.reasoning ?? '').not.toContain('Replaced by this record');
    }
    const prefix = await readers.current('memory.search', { topicPrefix: 'fixture/' });
    expect(prefix.count).toBe(CURRENT.length);
    expect(prefix.results.find(({ id }: { id: string }) => id === 'live').refined_from).toBe(
      JSON.stringify(['no_status'])
    );
  });

  it('keeps the rest off the timeline', async () => {
    expect(ids((await readers.current('memory.read:timeline', {})).records)).toEqual(
      CURRENT.toSorted()
    );
  });

  it.each(NOT_CURRENT)('answers %s exactly as a record that does not exist', async (id) => {
    expect(await readers.current('memory.read:record', { memory_id: id })).toEqual(
      await readers.current('memory.read:record', { memory_id: 'missing' })
    );
    // The id is echoed as it was given.
    const missing = await readers.current('memory.read:provenance', { memory_id: ' missing ' });
    expect(await readers.current('memory.read:provenance', { memory_id: ` ${id} ` })).toEqual({
      ...missing,
      memoryId: ` ${id} `,
    });
  });

  it.each(CURRENT)('reads %s whole', async (id) => {
    expect((await readers.current('memory.read:record', { memory_id: id })).record.id).toBe(id);
    expect((await readers.current('memory.read:provenance', { memory_id: id })).reason).not.toBe(
      'unknown_memory'
    );
  });

  it('gives a graph of current nodes, edges and predecessors, whatever history is asked for', async () => {
    for (const history of ['current', 'all'] as const) {
      const input = { view: 'neighbors', seeds: [{ kind: 'memory', id: 'live' }], history };
      const page = await readers.current('graph.query', input);
      expect(refs(page)).toEqual(CURRENT.toSorted());
      expect(page.edges.map((edge: { id: string }) => edge.id)).toEqual(['edge_no_status']);
      expect(
        page.nodes.find(({ ref }: { ref: { id: string } }) => ref.id === 'live').data.replaces
      ).toEqual(['no_status']);
    }
  });

  it('reads history when the host states it, as a consumer without the option does', async () => {
    const reads: Array<[string, object]> = [
      ['memory.search', { topicPrefix: 'fixture/' }],
      ['memory.search', { query: 'Fixture statement', limit: 20 }],
      ['memory.read:timeline', {}],
      ['memory.read:record', { memory_id: 'replaced' }],
      ['memory.read:provenance', { memory_id: 'stale' }],
      [
        'graph.query',
        {
          view: 'detail',
          seeds: [{ kind: 'memory', id: 'replaced' }],
          history: 'all',
          asOf: 9_000,
        },
      ],
    ];
    for (const [action, input] of reads)
      expect(await readers.current(action, input, true), action).toEqual(
        await readers.plain(action, input)
      );
    expect((await readers.plain('memory.read:record', { memory_id: 'replaced' })).record.id).toBe(
      'replaced'
    );
    expect(ids((await readers.plain('memory.read:timeline', {})).records)).toHaveLength(
      RECORDS.length
    );
  });

  it('does not let a caller ask for history the host did not state', async () => {
    for (const action of ['memory.read:record', 'memory.read:provenance'])
      await expect(
        readers.current(action, { memory_id: 'replaced', memoryHistory: true })
      ).rejects.toThrow('invalid_input');
  });
});
