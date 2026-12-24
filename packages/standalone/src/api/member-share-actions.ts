import {
  type ActionRegistration,
  createPrincipalRepository,
  readMemoryRecordById,
  saveJudgmentRecord,
  type DatabaseInstance,
  type JudgmentAccess,
  type MemoryRecord,
  type MemoryScopeRef,
} from '@jungjaehoon/mama-core';
import {
  amendedRecordIds,
  ownerRuleIds,
  ownerSpeaking,
  holdsOwnerRole,
} from '../runtime/owner-authority.js';
import { roomChannel } from '../runtime/principal-access.js';
import { invalidInput } from '../utils/invalid-input.js';
import type { ProductRegistration } from './action-rights.js';

interface MemberSharePorts {
  adapter: DatabaseInstance;
  ownerPrincipalId: string;
  ownerDefaultScopes: readonly MemoryScopeRef[];
  isOwnerMessageTurn(sourceMessageRef: string, principalId: string): boolean;
}

function denied(message: string): Error {
  const error = new Error(message);
  error.name = 'denied';
  return error;
}

/**
 * A member changes shared records only in a group room, where the team sees it (owner decision
 * 2026-10-09). Room access carries partition authority; in a DM only personal records change.
 * A record with no binding is not the member's either. A missing record is left to core.
 */
export function guardMemberSharedRecords(
  registration: ActionRegistration,
  adapter: DatabaseInstance,
  ownerPrincipalId: string
): ActionRegistration {
  const action = registration.contract.name;
  return {
    ...registration,
    exec: async (input, context) => {
      const principalId = context.access.principalId;
      if (principalId !== ownerPrincipalId) {
        const ids = amendedRecordIds(action, input);
        const room = roomChannel(context.access) !== undefined;
        // Owner rule corrections are decided by the owner-rule guard.
        const rules = room ? ownerRuleIds(adapter, ids, ownerPrincipalId) : new Set<string>();
        for (const id of ids) {
          const bindings = adapter
            .prepare(
              `SELECT s.kind, s.external_id FROM decisions d
               LEFT JOIN memory_scope_bindings b ON b.memory_id = d.id
               LEFT JOIN memory_scopes s ON s.id = b.scope_id
               WHERE d.id = ?`
            )
            .all(id) as Array<{ kind: string | null; external_id: string | null }>;
          if (
            bindings.length > 0 &&
            (bindings.some((binding) => binding.kind === null) ||
              (roomChannel(context.access) === undefined &&
                !bindings.every(
                  (binding) => binding.kind === 'user' && binding.external_id === principalId
                )))
          )
            throw denied(
              `${id} is not only yours: shared records change in the common channel. ` +
                'Save your own note instead, or ask in the common channel.'
            );
          // Retiring or replacing changes the record for every reader, so a room needs every
          // binding within its grants, not just one.
          if (
            room &&
            !rules.has(id) &&
            !bindings.every((binding) =>
              context.access.scopes.some(
                (scope) => scope.kind === binding.kind && scope.id === binding.external_id
              )
            )
          )
            throw denied(
              `${id} is also bound outside your granted projects; ask an owner to change it.`
            );
        }
      }
      return await registration.exec(input, context);
    },
  };
}

function revisionText(record: MemoryRecord) {
  return {
    id: record.id,
    createdAt: record.created_at,
    summary: record.summary,
    details: record.details,
    ...(record.applies_when === undefined ? {} : { appliesWhen: record.applies_when }),
    ...(record.steps === undefined ? {} : { steps: record.steps }),
    ...(record.evidence_checks === undefined ? {} : { evidenceChecks: record.evidence_checks }),
  };
}

export function memberShareActionRegistrations(ports: MemberSharePorts): ProductRegistration[] {
  return [
    {
      callers: ['owner_dm', 'member_dm'],
      quotesExternalText: false,
      contract: {
        name: 'memory.share',
        recallableWrite: true,
        summary:
          'Share a personal memory record and its whole revision history at sharing time with a granted project partition, or from an owner-role DM into common records (omit partition_id), only in your own message turn. A later private revision needs another share. The original stays private; returns the appended share record id.',
        inputSchema: {
          type: 'object',
          additionalProperties: false,
          required: ['memory_id', 'reason'],
          properties: {
            memory_id: {
              type: 'string',
              pattern: '\\S',
              description: 'Record bound only to your personal user scope.',
            },
            partition_id: {
              type: 'string',
              pattern: '\\S',
              description:
                'Required for a plain member: project partition id from active memory read grants. Omit for an owner-role DM share into the common records.',
            },
            reason: {
              type: 'string',
              pattern: '\\S',
              description: 'Why you consent to sharing this record and its history.',
            },
          },
        },
        examples: [
          {
            title: 'Share a personal review history',
            input: {
              memory_id: 'fixture-memory',
              partition_id: 'fixture-partition',
              reason: 'Share the review history with the project.',
            },
          },
        ],
      },
      exec: async (input, context) => {
        const {
          memory_id: memoryId,
          partition_id: partitionId,
          reason,
        } = input as {
          memory_id: string;
          partition_id?: string;
          reason: string;
        };
        if (!context.operationId?.trim()) throw invalidInput('memory.share requires operationId');
        const repository = createPrincipalRepository(ports.adapter);
        const principal = repository.findById(context.access.principalId);
        if (
          principal?.kind !== 'member' ||
          principal.status !== 'active' ||
          principal.principalId === ports.ownerPrincipalId
        )
          throw denied('memory.share requires an active member; the owner shares by binding work');
        // The same host-stated principal, chat ref and live-turn predicate as owner chat consent.
        if (
          !ownerSpeaking(context, principal.principalId) ||
          !ports.isOwnerMessageTurn(context.session!.sourceMessageRef!, principal.principalId)
        )
          throw denied('memory.share is available only in the member own message turn');
        const ownerRole = holdsOwnerRole(repository, principal.principalId);
        if (ownerRole && partitionId !== undefined)
          throw invalidInput(
            'Omit partition_id to share an owner personal record into the common records'
          );
        if (!ownerRole) {
          if (!partitionId?.trim()) throw invalidInput('A member share requires partition_id');
          if (
            ports.ownerDefaultScopes.some(
              (scope) => scope.kind === 'project' && scope.id === partitionId
            )
          )
            throw denied('The partition is an owner default scope');
          if (
            !repository
              .listActiveGrants(principal.principalId)
              .some(
                ({ scope }) =>
                  scope.kind === 'memory' &&
                  scope.scopeKind === 'project' &&
                  scope.scopeId === partitionId
              )
          )
            throw denied('The partition requires an active project memory read grant');
        }

        const readable = [...context.access.scopes, ...(context.access.readScopes ?? [])];
        const record = await readMemoryRecordById(ports.adapter, memoryId, readable);
        if (
          !record ||
          'state' in record ||
          record.scopes.length !== 1 ||
          record.scopes[0]!.kind !== 'user' ||
          record.scopes[0]!.id !== principal.principalId
        )
          throw denied('The record must be bound only to the member personal user scope');
        // The caller's operation id itself, so operation.get recovers a lost response.
        const commandId = context.operationId;
        // Only the current revision is shared; an earlier or stale one would reach readers as live.
        // A recorded operation goes on to core's replay, which answers it whatever came after.
        const recorded =
          ports.adapter
            .prepare('SELECT 1 FROM command_bindings WHERE command_id = ?')
            .get(commandId) !== undefined;
        if (!recorded && record.status !== 'active')
          throw invalidInput(
            'Share the current revision of the record, not a replaced or stale one'
          );
        // Enumerate ids only, including every replaces branch and legacy supersedes. Read all
        // content through the existing scope-checked record read, never through this metadata query.
        const earlier = ports.adapter
          .prepare(
            `
        WITH RECURSIVE revisions(id) AS (
          SELECT ?
          UNION
          SELECT d.supersedes FROM decisions d JOIN revisions r ON r.id = d.id
          WHERE d.supersedes IS NOT NULL
          UNION
          SELECT e.object_id FROM twin_edges e JOIN revisions r ON r.id = e.subject_id
          WHERE e.subject_kind = 'memory' AND e.object_kind = 'memory' AND e.edge_type = 'supersedes'
        ) SELECT id FROM revisions WHERE id <> ?`
          )
          .all(record.id, record.id) as Array<{ id: string }>;
        // Which revision each one replaced, and why, so branches and reasons survive in the share.
        const replaced = (id: string) => {
          const rows = ports.adapter
            .prepare(
              `
        SELECT d.supersedes AS id, NULL AS reason FROM decisions d
        WHERE d.id = ? AND d.supersedes IS NOT NULL
        UNION
        SELECT e.object_id AS id, e.reason_text AS reason FROM twin_edges e
        WHERE e.subject_kind = 'memory' AND e.subject_id = ? AND e.object_kind = 'memory'
          AND e.edge_type = 'supersedes'
        ORDER BY id`
            )
            .all(id, id) as Array<{ id: string; reason: string | null }>;
          // A replacement can be recorded both as the column and as an edge; keep one per id.
          const byId = new Map<string, string | null>();
          for (const row of rows) byId.set(row.id, byId.get(row.id) ?? row.reason);
          return [...byId].map(([predecessor, reason]) => ({ id: predecessor, reason }));
        };
        const revisions = [];
        for (const { id } of earlier) {
          const revision = await readMemoryRecordById(ports.adapter, id, readable);
          if (!revision || 'state' in revision)
            throw denied(
              'The whole revision history must be readable by the member before sharing'
            );
          revisions.push({ ...revisionText(revision), replaces: replaced(revision.id) });
        }
        // Legacy records carry ISO text timestamps; numbers and text both order by time.
        const time = (value: number | string) =>
          typeof value === 'number' ? value : Date.parse(value);
        revisions.sort((a, b) => time(a.createdAt) - time(b.createdAt) || a.id.localeCompare(b.id));
        const scopes: MemoryScopeRef[] = [
          { kind: 'user', id: principal.principalId },
          ...(ownerRole ? ports.ownerDefaultScopes : [{ kind: 'project', id: partitionId! }]),
        ];
        // This authority exists only for the append below; the ordinary member access stays intact.
        const shareAccess: JudgmentAccess = {
          principalId: principal.principalId,
          agentId: context.access.agentId,
          scopes,
          defaultScopes: scopes,
          actions: ['memory.share'],
        };
        return saveJudgmentRecord(
          ports.adapter,
          {
            topic: record.topic,
            kind: ownerRole && record.kind === 'workflow' ? 'workflow' : 'fact',
            summary: record.summary,
            ...(ownerRole && record.kind === 'workflow'
              ? {
                  appliesWhen: record.applies_when,
                  steps: record.steps,
                  evidenceChecks: record.evidence_checks,
                }
              : {}),
            details: JSON.stringify({
              memoryId: record.id,
              ...(ownerRole ? { commonScopes: ports.ownerDefaultScopes } : { partitionId }),
              reason,
              current: { ...revisionText(record), replaces: replaced(record.id) },
              revisions,
            }),
            scopes,
            source: { package: 'mama-os', source_type: 'memory.share' },
            links: [
              {
                relation: 'mentions',
                target: { kind: 'memory', id: record.id },
                attrs: { reason },
              },
            ],
          },
          shareAccess,
          commandId,
          { ...context.session, toolName: 'memory.share' }
        );
      },
    },
  ];
}
