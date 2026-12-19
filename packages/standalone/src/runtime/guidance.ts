import type { MemoryRecord, MemoryScopeRef } from '@jungjaehoon/mama-core';
import type { TurnLesson } from './stimulus-delivery.js';

export const RULE_KINDS = ['lesson', 'preference', 'constraint', 'workflow'] as const;

function isOwnerGuidanceRecord(record: MemoryRecord): boolean {
  return (RULE_KINDS as readonly string[]).includes(record.kind);
}

/** Active guidance among the search hits, in the search's own order. */
export function guidanceInSearchOrder(
  hitIds: readonly string[],
  records: readonly MemoryRecord[],
  limit: number,
  ownerRuleRecordIds: ReadonlySet<string>,
  skillScopes: readonly MemoryScopeRef[] = []
): TurnLesson[] {
  const active = new Map(
    records
      .filter((record) => isOwnerGuidanceRecord(record) && record.status === 'active')
      .map((record) => [record.id, record])
  );
  return hitIds
    .flatMap((id) => {
      const record = active.get(id);
      return record
        ? [
            {
              id: record.id,
              topic: record.topic,
              summary: record.summary,
              ...(record.applies_when ? { appliesWhen: record.applies_when } : {}),
              ...(record.kind === 'workflow' &&
              record.scopes.some((scope) =>
                skillScopes.some(
                  (admitted) => admitted.kind === scope.kind && admitted.id === scope.id
                )
              )
                ? { skillId: record.id }
                : {}),
              ownerRule: ownerRuleRecordIds.has(record.id),
            },
          ]
        : [];
    })
    .slice(0, limit);
}
