import type { CoreDatabase } from './core-db.js';

/**
 * Whether an input of this person is about to run or running: pending and due, or claimed with a
 * delivery not parked as uncertain. One waiting out a retry backoff or parked for reconciliation
 * can take hours, and runs in whatever conversation is there by then.
 */
export function hasWaitingInput(
  adapter: CoreDatabase['adapter'],
  principalId: string,
  now: number
): boolean {
  return (
    adapter
      .prepare(
        `SELECT 1 FROM mailbox_inputs m LEFT JOIN native_input_deliveries n ON n.input_id = m.id
          WHERE m.principal_id = ?
            AND ((m.status = 'pending' AND COALESCE(m.retry_after, 0) <= ?)
              OR (m.status = 'claimed' AND (n.state IS NULL OR n.state != 'uncertain')))
          LIMIT 1`
      )
      .get(principalId, now) !== undefined
  );
}

/**
 * Inputs not yet done: pending, or claimed and queued or running (not parked as uncertain).
 * Everyone's, one person's, or one person's in one chat (a room input's channel is its group's
 * chat). A claimed input may wait on the person's chain while another conversation of theirs runs.
 */
export function countInputsNotDone(
  adapter: CoreDatabase['adapter'],
  scope: { principalId?: string; channel?: string }
): number {
  const row = adapter
    .prepare(
      `SELECT COUNT(*) AS count FROM mailbox_inputs m
         LEFT JOIN native_input_deliveries n ON n.input_id = m.id
        WHERE (m.status = 'pending' OR (m.status = 'claimed' AND (n.state IS NULL OR n.state != 'uncertain')))
          AND (? IS NULL OR m.principal_id = ?) AND (? IS NULL OR m.channel_key = ?)`
    )
    .get(
      scope.principalId ?? null,
      scope.principalId ?? null,
      scope.channel ?? null,
      scope.channel ?? null
    ) as { count: number };
  return row.count;
}
