/**
 * Which memory records are current: the status is active (or unset, as on rows from before the
 * column) and no other record replaced it. Superseded, stale and contradicted records are
 * history. Every read a consumer limits to current memory applies this one rule.
 */
import type { DatabaseAdapter, DecisionRecord } from '../db-manager.js';
import type { WorkGraphPage, WorkReference } from './judgment-types.js';

/** The rule as an SQL condition on a `decisions` row, `alias` being the table's name there. */
export function currentMemorySql(alias?: string): string {
  const row = alias === undefined ? '' : `${alias}.`;
  return `COALESCE(${row}status, 'active') = 'active' AND ${row}superseded_by IS NULL`;
}

/** The ids that name a stored record which is no longer current. */
export function historicalMemoryIds(
  adapter: DatabaseAdapter,
  ids: Iterable<string>
): ReadonlySet<string> {
  const rows = adapter
    .prepare(
      `SELECT id FROM decisions
        WHERE id IN (SELECT value FROM json_each(?)) AND NOT (${currentMemorySql()})`
    )
    .all(JSON.stringify([...ids])) as Array<{ id: string }>;
  return new Set(rows.map(({ id }) => id));
}

/** Ledger rows without what a replacing record keeps about the one it replaced. */
export function withoutPredecessors<T extends DecisionRecord>(
  adapter: DatabaseAdapter,
  rows: readonly T[]
): T[] {
  const refined = rows.map((row) => {
    // Stored as a JSON array of ids.
    const { refined_from } = row;
    return typeof refined_from === 'string' ? (JSON.parse(refined_from) as string[]) : [];
  });
  const historical = historicalMemoryIds(adapter, refined.flat());
  return rows.map((row, index) => {
    const kept: T & { payload_json?: unknown } = { ...row };
    if (kept.supersedes) {
      delete kept.supersedes;
      // The payload carries the pointers a rollback reads.
      delete kept.payload_json;
    }
    const current = refined[index]!.filter((id) => !historical.has(id));
    if (current.length === 0) delete kept.refined_from;
    else if (current.length < refined[index]!.length) kept.refined_from = JSON.stringify(current);
    return kept;
  });
}

/** A graph page without records that are not current, edges that touch one, or their ids. */
export function currentGraphPage(adapter: DatabaseAdapter, page: WorkGraphPage): WorkGraphPage {
  const endpoints = (edge: WorkGraphPage['edges'][number]) => [
    edge.from,
    edge.to,
    edge.resolvedFrom,
    edge.resolvedTo,
  ];
  const replaces = (node: WorkGraphPage['nodes'][number]): string[] =>
    'replaces' in node.data ? node.data.replaces : [];
  const refs = [...page.nodes.map(({ ref }) => ref), ...page.edges.flatMap(endpoints)];
  const historical = historicalMemoryIds(adapter, [
    ...refs.flatMap((ref) => (ref.kind === 'memory' ? [ref.id] : [])),
    ...page.nodes.flatMap(replaces),
  ]);
  const isCurrent = (ref: WorkReference) => ref.kind !== 'memory' || !historical.has(ref.id);
  return {
    ...page,
    nodes: page.nodes
      .filter(({ ref }) => isCurrent(ref))
      .map((node) =>
        'replaces' in node.data
          ? {
              ...node,
              data: { ...node.data, replaces: replaces(node).filter((id) => !historical.has(id)) },
            }
          : node
      ),
    edges: page.edges.filter((edge) => endpoints(edge).every(isCurrent)),
  };
}
