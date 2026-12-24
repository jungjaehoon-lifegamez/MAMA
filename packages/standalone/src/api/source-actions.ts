import type { ActionContext, ActionSchemaObject } from '@jungjaehoon/mama-core';
import type { MemoryReadAllowance } from '@jungjaehoon/mama-core/api/catalog';
import type { StoredSourceReader } from './stored-source-reader.js';
import type { TimeZoneSetting } from '../runtime/timezone.js';
import { EVERY_CONVERSATION, type ProductRegistration } from './action-rights.js';

export interface SourcePorts {
  stored?: StoredSourceReader | null;
  timeZone: TimeZoneSetting;
}

/** The observation handles a source read surfaced: search its hits, read the refs it opened. */
function receiptRefs(action: string, data: unknown): string[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const body = data as Record<string, unknown>;
  const refOf = (value: unknown): string | null => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const ref = (value as Record<string, unknown>).observationRef;
      if (typeof ref === 'string' && ref.trim() !== '') return ref;
    }
    return null;
  };
  if (action === 'source.search')
    return Array.isArray(body.hits)
      ? body.hits.flatMap((hit) => (refOf(hit) === null ? [] : [refOf(hit)!]))
      : [];
  if (action === 'source.read') {
    // A batch read lists one result per ref; a single read is the observation itself. A failed
    // per-ref result opened nothing, so only completed refs count.
    if (Array.isArray(body.results))
      return body.results.flatMap((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
        const ref = refOf(entry);
        return (entry as Record<string, unknown>).status === 'completed' && ref !== null
          ? [ref]
          : [];
      });
    const single = refOf(body);
    return single === null ? [] : [single];
  }
  return [];
}

/**
 * The read receipt (docs/development/work/ledger-upkeep.md, U2): source.search and source.read
 * store every observation handle they returned in tool_traces.evidence_json, in full, so the
 * write-back scan can tell which questions read sources. output_summary is bounded at 4,000 chars
 * and 40 array items (trace-summary.ts), so it can never be the source of truth. Returns a JSON
 * object string (never an array; the trace store requires an object), or undefined when the call
 * surfaced no handle. The paged `nextRead` re-reads the same ref, so handles are deduplicated.
 */
export function readReceiptEvidence(action: string, data: unknown): string | undefined {
  if (action !== 'source.search' && action !== 'source.read') return undefined;
  const observationRefs = [...new Set(receiptRefs(action, data))];
  return observationRefs.length === 0 ? undefined : JSON.stringify({ observationRefs });
}

function replayReadAllowance(
  allowance: MemoryReadAllowance | undefined
): { maxSourceMs: number } | undefined {
  if (allowance?.maxSourceMs === undefined || allowance.maxSourceMs === null) return undefined;
  return { maxSourceMs: allowance.maxSourceMs };
}

function sourceName(input: unknown, action: string): string {
  const source = (input as { source?: unknown }).source;
  if (typeof source !== 'string' || source.trim() === '') {
    const error = new Error(`${action} requires a nonblank source`);
    error.name = 'invalid_input';
    throw error;
  }
  return source.trim();
}

function readWindow(body: Record<string, unknown>): {
  content_offset?: unknown;
  content_limit?: unknown;
} {
  return {
    ...(body.content_offset === undefined ? {} : { content_offset: body.content_offset }),
    ...(body.content_limit === undefined ? {} : { content_limit: body.content_limit }),
  };
}

function displaySourceTime(value: unknown, timeZone: string): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const result = value as Record<string, unknown>;
  if (Array.isArray(result.results)) {
    return {
      ...result,
      results: result.results.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
        const item = entry as Record<string, unknown>;
        return item.status === 'completed'
          ? { ...item, data: displaySourceTime(item.data, timeZone) }
          : entry;
      }),
    };
  }
  const sourceAt = result.sourceAt;
  const ms =
    typeof sourceAt === 'number'
      ? sourceAt
      : typeof sourceAt === 'string'
        ? Date.parse(sourceAt)
        : Number.NaN;
  return Number.isFinite(ms)
    ? {
        ...result,
        sourceTime: `${new Date(ms).toLocaleString('ko-KR', { timeZone })} (${timeZone})`,
      }
    : value;
}

function storedReader(ports: SourcePorts): StoredSourceReader {
  if (!ports.stored) {
    const error = new Error('Stored source reader is not configured');
    error.name = 'source_unavailable';
    throw error;
  }
  return ports.stored;
}

function assertGrantedSource(source: string, access: ActionContext['access']): void {
  if (access.connectors?.includes(source)) return;
  // Not worded as a permission problem: the usual cause is a chat platform named directly
  // although it is stored as a family inside another source. One message for unknown and
  // ungranted names, so it never tells a member which other connectors exist.
  const error = new Error(
    `${source} is not one of your readable connectors: ${[...(access.connectors ?? [])].sort().join(', ') || '(none)'}. Your context lists each readable source with the chat families stored inside it; name that source.`
  );
  error.name = 'denied';
  throw error;
}

const timeValue: ActionSchemaObject = {
  description: 'Epoch milliseconds or timezone-aware ISO time, e.g. 1760000000000.',
  oneOf: [
    { type: 'integer', minimum: 0 },
    {
      type: 'string',
      pattern: '^\\d{4}-\\d{2}-\\d{2}T.*(?:Z|[+-]\\d{2}:\\d{2})$',
    },
  ],
};

const sourceSchema = {
  type: 'object' as const,
  required: ['source'],
  additionalProperties: false,
  properties: {
    source: {
      type: 'string' as const,
      pattern: '\\S',
      description: 'Connector name, e.g. "slack"; do not put the message id here.',
    },
    view: { type: 'string' as const, enum: ['stored'], description: 'Read view, e.g. "stored".' },
    detail: {
      type: 'string' as const,
      enum: ['compact', 'full'],
      description: 'Search result detail, e.g. "full".',
    },
    channel: {
      type: 'string' as const,
      description:
        'Stored channel value to narrow to: channel as source.search hits and source.recent list it (not the channelName or the source.recent key), e.g. "channel_123".',
    },
    from: timeValue,
    to: timeValue,
    query: {
      type: 'string' as const,
      description: 'Text to find in preserved observations, e.g. "review".',
    },
    limit: {
      type: 'integer' as const,
      minimum: 1,
      maximum: 100,
      description: 'Maximum search hits, e.g. 20.',
    },
    cursor: {
      type: 'string' as const,
      description: 'Opaque search page cursor, e.g. "cursor_20".',
    },
    observationRef: {
      type: 'string' as const,
      pattern: '\\S',
      description: 'Exact stored observation handle returned by search/delta, e.g. "obs_123".',
    },
    content_offset: {
      type: 'integer' as const,
      minimum: 0,
      description: 'Character offset for a bounded read, e.g. 0.',
    },
    content_limit: {
      type: 'integer' as const,
      minimum: 1,
      maximum: 4_000,
      description: 'Maximum characters returned by a read; at most 4000.',
    },
  },
};

const observationRefsSchema: ActionSchemaObject = {
  type: 'array',
  minItems: 1,
  maxItems: 500,
  description: 'Several exact observation handles from one source delta, up to 500 refs.',
  items: {
    type: 'string',
    pattern: '\\S',
    description: 'Exact stored observation handle from the source delta, e.g. "obs_123".',
  },
};

const sourceReadSchema = {
  ...sourceSchema,
  required: [] as const,
  properties: {
    ...sourceSchema.properties,
    observationRefs: observationRefsSchema,
  },
  oneOf: [
    { type: 'object' as const, required: ['observationRef'] as const },
    { type: 'object' as const, required: ['observationRefs'] as const },
  ],
};

export function sourceActionRegistrations(ports: SourcePorts): ProductRegistration[] {
  return [
    {
      callers: EVERY_CONVERSATION,
      quotesExternalText: true,
      contract: {
        name: 'source.search',
        summary:
          'Search or page preserved source observations. Search results are bounded navigation hits; read the cited observation explicitly for the original content.',
        inputSchema: sourceSchema,
        examples: [
          {
            title: 'Find preserved source evidence',
            input: { source: 'connector', query: 'term', detail: 'compact' },
          },
        ],
      },
      exec: (input, context) => {
        const source = sourceName(input, 'source.search');
        assertGrantedSource(source, context.access);
        const allowance = replayReadAllowance(context.readAllowance);
        const result =
          allowance === undefined
            ? storedReader(ports).search(source, input as Record<string, unknown>, context.access)
            : storedReader(ports).search(
                source,
                input as Record<string, unknown>,
                context.access,
                allowance
              );
        const data = result as { hits?: Array<Record<string, unknown>> };
        return {
          ...result,
          ...(Array.isArray(data.hits)
            ? {
                hits: data.hits.map((hit) => {
                  const sourceAt = hit.source_at;
                  const timestamp =
                    typeof sourceAt === 'string' ? Date.parse(sourceAt) : Number.NaN;
                  const content =
                    typeof hit.content_preview === 'string' ? hit.content_preview : '';
                  const metadata =
                    hit.metadata && typeof hit.metadata === 'object' && !Array.isArray(hit.metadata)
                      ? (hit.metadata as Record<string, unknown>)
                      : {};
                  const channel = typeof hit.channel_id === 'string' ? hit.channel_id : null;
                  const channelName = hit.channel_name ?? metadata.channelName;
                  return {
                    author: hit.author_label ?? null,
                    channel,
                    ...(typeof channelName === 'string' && channelName !== channel
                      ? { channelName }
                      : {}),
                    time: Number.isFinite(timestamp)
                      ? `${new Date(timestamp).toLocaleString('ko-KR', { timeZone: ports.timeZone.get() })} (${ports.timeZone.get()})`
                      : null,
                    text: content.replace(/\s+/g, ' ').trim().slice(0, 200),
                    observationRef: hit.raw_id ?? null,
                  };
                }),
              }
            : {}),
        };
      },
    },
    {
      callers: EVERY_CONVERSATION,
      quotesExternalText: true,
      contract: {
        name: 'source.read',
        summary:
          'Read a bounded slice using one observationRef, or read up to 500 observationRefs from one source delta in one call. Batch results contain one per-ref result or error; continue with each nextRead until complete.',
        inputSchema: sourceReadSchema,
        examples: [
          {
            title: 'Read cited source evidence',
            input: { source: 'connector', observationRef: 'observation-reference' },
          },
          {
            title: 'Read source-delta evidence in one batch',
            input: {
              source: 'connector',
              observationRefs: ['observation-reference-1', 'observation-reference-2'],
            },
          },
        ],
      },
      exec: (input, context) => {
        const body = input as Record<string, unknown>;
        const allowance = replayReadAllowance(context.readAllowance);
        const timeZone = ports.timeZone.get();
        if (body.source === undefined && Array.isArray(body.observationRefs)) {
          // Observation refs are unique, so each ref names its own source.
          const reader = storedReader(ports);
          return {
            results: body.observationRefs.map((ref) => {
              try {
                const data =
                  allowance === undefined
                    ? reader.readObservation(
                        String(ref),
                        context.access,
                        undefined,
                        readWindow(body)
                      )
                    : reader.readObservation(
                        String(ref),
                        context.access,
                        allowance,
                        readWindow(body)
                      );
                return {
                  observationRef: ref,
                  status: 'completed',
                  data: displaySourceTime(data, timeZone),
                };
              } catch (error) {
                return {
                  observationRef: ref,
                  status: 'failed',
                  error: error instanceof Error ? error.message : String(error),
                };
              }
            }),
          };
        }
        if (body.source === undefined && typeof body.observationRef === 'string') {
          const data =
            allowance === undefined
              ? storedReader(ports).readObservation(
                  body.observationRef,
                  context.access,
                  undefined,
                  readWindow(body)
                )
              : storedReader(ports).readObservation(
                  body.observationRef,
                  context.access,
                  allowance,
                  readWindow(body)
                );
          return displaySourceTime(data, timeZone);
        }
        const source = sourceName(input, 'source.read');
        assertGrantedSource(source, context.access);
        const data =
          allowance === undefined
            ? storedReader(ports).read(source, body, context.access)
            : storedReader(ports).read(source, body, context.access, allowance);
        return displaySourceTime(data, timeZone);
      },
    },
  ];
}
