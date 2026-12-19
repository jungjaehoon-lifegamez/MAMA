import type { ActionRegistration, DatabaseInstance } from '@jungjaehoon/mama-core';

type Row = Record<string, unknown>;
const object = (value: unknown): value is Row =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const reads = new Set([
  'memory.search',
  'memory.read:record',
  'memory.read:provenance',
  'memory.read:timeline',
  'graph.query',
]);

/**
 * Host-stated mark on the owner's Viewer calls. The Viewer browses the saved history (archive,
 * timeline, detail and evidence), so these reads pass through unfiltered; agent recall stays
 * current-only. Only host code builds action contexts, so a caller cannot set it.
 */
export const VIEWER_HISTORY_READ = Symbol('viewer history read');

// Enforce currency on the result of the scoped product action. The PC history
// editor has its own registration and deliberately retains superseded records.
export function currentMemoryReads(
  db: DatabaseInstance,
  registration: ActionRegistration
): ActionRegistration {
  const name = registration.contract.name;
  if (!reads.has(name)) return registration;
  const contract = { ...registration.contract };
  if (name === 'memory.search')
    contract.summary =
      'Search current memories by query, or list current entries by topicPrefix. Replaced records and links to them are omitted.';
  if (name === 'graph.query') {
    contract.summary += ' Only current memory nodes are available.';
    contract.examples = contract.examples?.filter((x) => x.input.history !== 'all');
  }
  return {
    contract,
    exec: async (input, context) => {
      if ((context as { [VIEWER_HISTORY_READ]?: boolean })[VIEWER_HISTORY_READ] === true)
        return registration.exec(input, context);
      const cache = new Map<string, boolean>();
      function obsolete(id: unknown) {
        if (typeof id !== 'string' || !id) return false;
        if (!cache.has(id)) {
          const row = db
            .prepare(
              "SELECT 1 AS hidden FROM decisions WHERE id=? AND (status IN ('superseded','stale','contradicted') OR superseded_by IS NOT NULL) LIMIT 1"
            )
            .get(id);
          cache.set(id, !!row);
        }
        return cache.get(id)!;
      }
      const q = object(input) ? input : {};
      const direct = name === 'memory.read:record' || name === 'memory.read:provenance';
      const target = typeof q.memory_id === 'string' ? q.memory_id.trim() : '';
      // A replaced record answers exactly as a missing one, so a caller cannot tell a retired
      // record outside its scopes from one that does not exist.
      const absent = () =>
        name === 'memory.read:record'
          ? { record: null }
          : {
              // The id as given, as the scoped resolver echoes it.
              memoryId: q.memory_id,
              status: 'unresolved',
              modelRunId: null,
              contextPacketId: null,
              events: [],
              unresolved: [],
              supports: [],
              memoryStatus: null,
              retired: false,
              reason: 'unknown_memory',
            };
      if (direct && obsolete(target)) return absent();
      const data = await registration.exec(
        name === 'graph.query' ? { ...q, history: 'current' } : input,
        context
      );
      cache.clear();
      if (direct) return obsolete(target) ? absent() : data;
      if (!object(data)) return data;
      const live = (r: unknown) =>
        object(r) &&
        r.status !== 'superseded' &&
        r.status !== 'stale' &&
        r.status !== 'contradicted' &&
        !obsolete(r.id);
      if (name === 'memory.read:timeline' && Array.isArray(data.records))
        return { ...data, records: data.records.filter(live) };
      if (name === 'graph.query') {
        const hidden = (ref: unknown) => object(ref) && ref.kind === 'memory' && obsolete(ref.id);
        const nodes = Array.isArray(data.nodes)
          ? data.nodes
              .filter((n) => !hidden(n.ref))
              .map((n) => {
                if (n.data?.kind !== 'memory' || !Array.isArray(n.data.replaces)) return n;
                return {
                  ...n,
                  data: {
                    ...n.data,
                    replaces: n.data.replaces.filter((id: unknown) => !obsolete(id)),
                  },
                };
              })
          : [];
        const edges = Array.isArray(data.edges)
          ? data.edges.filter(
              (e) =>
                !hidden(e.from) && !hidden(e.to) && !hidden(e.resolvedFrom) && !hidden(e.resolvedTo)
            )
          : [];
        return { ...data, nodes, edges };
      }
      if (!Array.isArray(data.results)) return data;
      const results = data.results.filter(live).map((hit) => {
        const row = { ...hit };
        if (Array.isArray(row.links)) row.links = row.links.filter(live);
        // Ledger listings include internal rollback pointers even on the new row.
        if (row.supersedes) {
          delete row.supersedes;
          delete row.payload_json;
        }
        if (obsolete(row.related_to)) {
          delete row.related_to;
          delete row.edge_reason;
        }
        if (obsolete(row.refined_from)) delete row.refined_from;
        return row;
      });
      const out = { ...data, results };
      if ('count' in out) out.count = results.length;
      if ('meta' in out && object(out.meta)) out.meta = { ...out.meta, count: results.length };
      return out;
    },
  };
}
