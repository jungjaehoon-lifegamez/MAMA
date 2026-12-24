/**
 * The Viewer browses what was saved, replaced records included, over the same actions from which
 * the agent reads current records only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureMemoryScope } from '@jungjaehoon/mama-core/db-manager';
import { createKnowledge } from '@jungjaehoon/mama-core/knowledge';
import { createReportStore } from '../../src/api/report-handler.js';
import { createViewerServer } from '../../src/api/viewer-server.js';
import { createActionSurface } from '../../src/runtime/action-surface.js';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';

const cleanups: Array<() => unknown> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  vi.unstubAllEnvs();
});

it('shows the Viewer a replaced record that the agent does not get', async () => {
  const home = mkdtempSync(join(tmpdir(), 'viewer-history-'));
  cleanups.push(() => rmSync(home, { recursive: true, force: true }));
  vi.stubEnv('HOME', home);
  vi.stubEnv('MAMA_DB_PATH', join(home, 'state.db'));
  vi.stubEnv('MAMA_FORCE_TIER_3', 'true');
  const database = await openCoreDatabase({ path: join(home, 'state.db') });
  cleanups.push(() => database.close());
  const { adapter } = database;
  const timeZone = createTimeZoneSetting('UTC');
  const surface = createActionSurface({
    timeZone,
    runtimeRoot: home,
    configPath: join(home, 'config.yaml'),
    isOwnerMessageTurn: () => true,
    adapter,
    knowledge: createKnowledge({ adapter, embedder: null }),
    ownerPrincipalId: 'owner-test',
    agentId: 'agent-test',
  });
  const scope = surface.ownerAccess.scopes[0]!;
  const scopeId = ensureMemoryScope(adapter, scope.kind, scope.id);
  for (const [id, status, supersededBy] of [
    ['new', 'active', null],
    ['old', 'superseded', 'new'],
  ]) {
    adapter
      .prepare(
        `INSERT INTO decisions (id, topic, decision, summary, reasoning, confidence, created_at,
           updated_at, kind, status, superseded_by)
         VALUES (?, 'fixture/item', ?, ?, '', 0.8, 1000, 1000, 'fact', ?, ?)`
      )
      .run(id, `Fixture ${id}`, `Fixture ${id}`, status, supersededBy);
    adapter
      .prepare('INSERT INTO memory_scope_bindings (memory_id, scope_id) VALUES (?, ?)')
      .run(id, scopeId);
  }
  const server = createViewerServer({
    timeZone,
    dispatch: surface.dispatch,
    ownerAccess: surface.ownerAccess,
    getOwnerRuleIds: () => [],
    reportStore: createReportStore(),
    wikiRoot: home,
    port: 0,
  });
  await server.start();
  cleanups.push(() => server.stop());

  const timeline = await fetch(
    `http://127.0.0.1:${server.port}/api/memory/timeline?from=1970-01-01&to=1970-01-01`
  );
  expect(timeline.status).toBe(200);
  const shown = await timeline.text();
  expect(shown).toContain('Fixture new');
  expect(shown).toContain('Fixture old');

  const read = await surface.dispatch(
    { action: 'memory.read:timeline', input: { since: 0 } },
    { access: surface.ownerAccess }
  );
  expect(read).toMatchObject({ status: 'completed', data: { records: [{ id: 'new' }] } });
});
