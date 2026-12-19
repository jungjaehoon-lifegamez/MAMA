import { ensureMemoryScope } from '@jungjaehoon/mama-core/db-manager';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { NativeSessionHandle } from '@jungjaehoon/mama-core/runtime/runtime';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import {
  readOwnerMemoryRecords,
  createOwnerRuntime,
  runtimeModelRun,
  type OwnerRuntimeOptions,
} from '../../src/runtime/owner-runtime.js';
import {
  createPrincipalRepository,
  exportPrincipalRecords,
  erasePrincipalRecords,
} from '@jungjaehoon/mama-core';
import { createNativeSessionRunner } from '@jungjaehoon/mama-core/runtime/native-turn';
import { SessionPool } from '@jungjaehoon/mama-core/runtime/session-pool';
import { Mailbox } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { IModelRunner } from '@jungjaehoon/mama-core/runtime/drivers/types';
import { createOwnerPolicyProvider } from '../../src/runtime/owner-policy.js';
import { createClient } from '@jungjaehoon/mama-core/client/client';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';

const homes: string[] = [];

afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

describe('owner runtime assembly', () => {
  it('exports and wipes member parent and child runs after their mailbox inputs are pruned', async () => {
    const home = mkdtempSync(join(tmpdir(), 'member-pruned-runs-'));
    homes.push(home);
    const handle = await openCoreDatabase({ path: join(home, 'state.db') });
    const pool = new SessionPool();
    try {
      const db = handle.adapter;
      const member = createPrincipalRepository(db).registerMember({
        connector: 'fixture',
        namespace: 'fixture',
        externalId: 'fixture-member',
        now: 1,
      });
      const mailbox = new Mailbox(db);
      mailbox.enqueue({
        id: 'fixture-stimulus',
        kind: 'owner_message',
        principalId: member,
        channelKey: 'fixture-channel',
        occurredAt: 1,
        refs: [{ refId: 'fixture-ref', observationRef: null }],
      });
      const input = mailbox.claimNext()!;
      const agent = {
        backendType: 'claude',
        reportsModelRuns: true,
        prompt: async (_text, callbacks) => {
          callbacks?.onInputDispatch?.({
            backend: 'claude',
            sessionId: 'fixture-session',
            inputId: 'fixture-input',
          });
          await runner.withToolCaller(
            {
              session_id: 'fixture-session',
              tool_use_id: 'fixture-call',
              agent_id: 'fixture-child',
            },
            async () => ({ content: [{ type: 'text', text: 'fixture tool output' }] })
          );
          return {
            response: 'fixture completion',
            session_id: 'fixture-session',
            usage: { input_tokens: 1, output_tokens: 1 },
          };
        },
      } as IModelRunner;
      const runner = createNativeSessionRunner({
        agent,
        backend: 'claude',
        model: 'fixture',
        maxTurns: 10,
        isGatewayMode: false,
        runTokenBudget: 0,
        sessionPool: pool,
        turnPolicy: () => ({ channelKey: 'fixture-channel', systemLayers: [] }),
        executionContext: (request) => ({ ...request }),
        hostToolDefinitions: () => [],
        callTool: async () => ({}),
        modelRun: runtimeModelRun(
          { model: 'fixture', backend: 'claude', agentId: 'fixture-agent' } as OwnerRuntimeOptions,
          db
        ),
      });
      await runner.runTurn([{ type: 'text', text: 'fixture turn' }], {
        sessionKey: 'fixture-channel',
        nativeInputId: 'fixture-input',
        sourceMessageRef: 'fixture-stimulus',
        prepareAccess: async () => ({
          principalId: member,
          agentId: 'fixture-agent',
          scopes: [{ kind: 'user', id: member }],
        }),
      });
      for (const run of db.prepare('SELECT model_run_id FROM model_runs').all() as Array<{
        model_run_id: string;
      }>) {
        db.prepare(
          "INSERT INTO tool_traces (trace_id, model_run_id, tool_name, input_summary, execution_status, duration_ms, created_at) VALUES (?, ?, 'fixture-tool', 'private input', 'success', 1, 1)"
        ).run(`trace-${run.model_run_id}`, run.model_run_id);
      }
      mailbox.ack(input.id);
      db.prepare('UPDATE mailbox_inputs SET acked_at=1 WHERE id=?').run(input.id);
      mailbox.replayStale(1, Date.now());
      expect(db.prepare('SELECT id FROM mailbox_inputs').all()).toEqual([]);
      const exported = exportPrincipalRecords(db, member);
      expect(exported.stores.model_runs).toHaveLength(2);
      for (const run of exported.stores.model_runs) {
        expect(JSON.parse(String(run.input_refs_json))).toMatchObject({ principalId: member });
      }
      const parent = exported.stores.model_runs.find((r) => r.parent_model_run_id === null)!;
      expect(JSON.parse(String(parent.input_refs_json))).toMatchObject({
        nativeInputId: 'fixture-input',
        sourceMessageRef: 'fixture-stimulus',
      });
      const child = exported.stores.model_runs.find((r) => r.parent_model_run_id !== null)!;
      expect(JSON.parse(String(child.input_refs_json))).toMatchObject({
        nativeInputId: null,
        sourceMessageRef: 'subagent:fixture-child',
      });
      expect(exportPrincipalRecords(db, member).stores.tool_traces).toHaveLength(2);
      const receipt = erasePrincipalRecords(db, {
        principalId: member,
        commandId: 'fixture-erase',
      });
      expect(receipt.counts.model_runs).toMatchObject({ wiped: 2, in_flight: 0 });
      expect(receipt.counts.tool_traces.wiped).toBe(2);
      expect(
        db.prepare('SELECT input_refs_json, completion_summary FROM model_runs').all()
      ).toEqual([
        { input_refs_json: null, completion_summary: null },
        { input_refs_json: null, completion_summary: null },
      ]);
      expect(db.prepare('SELECT input_summary, tool_name FROM tool_traces').all()).toEqual([
        { input_summary: null, tool_name: 'erased' },
        { input_summary: null, tool_name: 'erased' },
      ]);
    } finally {
      pool.dispose();
      handle.close();
    }
  });

  it('omits erased records from the session and report memory reader', async () => {
    const home = mkdtempSync(join(tmpdir(), 'owner-erased-memory-'));
    homes.push(home);
    const handle = await openCoreDatabase({ path: join(home, 'state.db') });
    try {
      const db = handle.adapter;
      const scopeId = ensureMemoryScope(db, 'user', 'test-principal');
      for (const id of ['kept-record', 'erased-record']) {
        db.prepare(
          "INSERT INTO decisions (id, topic, decision, summary, kind, status, created_at, erased_at) VALUES (?, 'fixture', 'fixture content', 'fixture summary', 'preference', 'active', 1, ?)"
        ).run(id, id === 'erased-record' ? 2 : null);
        db.prepare('INSERT INTO memory_scope_bindings (memory_id, scope_id) VALUES (?, ?)').run(
          id,
          scopeId
        );
      }
      const scopes = [{ kind: 'user', id: 'test-principal' }];
      expect(
        (
          await readOwnerMemoryRecords(db, scopes, { status: 'active', excludeAmendments: true })
        ).map((r) => r.id)
      ).toEqual(['kept-record']);
      expect(
        (await readOwnerMemoryRecords(db, scopes, { status: 'active', kind: ['preference'] })).map(
          (r) => r.id
        )
      ).toEqual(['kept-record']);
    } finally {
      handle.close();
    }
  });

  it('routes authenticated Claude socket caller facts to the active native session', async () => {
    const home = mkdtempSync(join(tmpdir(), 'caller-socket-'));
    homes.push(home);
    const callAction = vi.fn(async () => ({ status: 'completed' as const, data: { ok: true } }));
    const owner = await createOwnerRuntime({
      backend: 'claude',
      model: 'fixture-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      scopes: [],
      nativeSession: { stop: async () => {}, callAction },
      maxTurns: 10,
      timeout: 1_000,
    });
    try {
      const client = createClient({
        socketPath: join(home, 'runtime.sock'),
        journalPath: join(home, 'journal.jsonl'),
        credential: readFileSync(join(home, 'credential'), 'utf8').trim(),
      });
      const caller = { session_id: 'session', tool_use_id: 'call', agent_id: 'child' };
      expect(
        await client.call({
          action: 'work.create',
          input: { topic: 'fixture' },
          operationId: 'op-fixture',
          session: { nativeCaller: caller },
        })
      ).toMatchObject({ status: 'completed' });
      expect(callAction).toHaveBeenCalledWith(
        { action: 'work.create', input: { topic: 'fixture' }, operationId: 'op-fixture' },
        caller
      );
    } finally {
      await owner.stop();
    }
  });
  it('reloads an external owner policy and fingerprints exact file bytes', () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-policy-'));
    homes.push(home);
    const provider = createOwnerPolicyProvider(home);

    expect(provider()).toMatchObject({ content: null, loaded: false });

    writeFileSync(join(home, 'owner-policy.md'), 'title format: owner policy\n', 'utf8');
    const first = provider();
    writeFileSync(join(home, 'owner-policy.md'), 'title format: updated policy\n', 'utf8');
    const second = provider();

    expect(first).toMatchObject({ content: 'title format: owner policy\n', loaded: true });
    expect(second).toMatchObject({ content: 'title format: updated policy\n', loaded: true });
    expect(second.fingerprint).not.toBe(first.fingerprint);
  });

  it('passes the embedder into real knowledge so work.create stores a vector', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-runtime-'));
    homes.push(home);
    const nativeSession: NativeSessionHandle = { stop: async () => {} };
    const embed = vi.fn(async () => new Float32Array(1024).fill(0.25));
    const owner = await createOwnerRuntime({
      backend: 'codex',
      model: 'test-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      scopes: [{ kind: 'project', id: 'scope' }],
      embedder: { embed },
      nativeSession,
      maxTurns: 20,
      timeout: 1_000,
    });
    try {
      expect(() => owner.principalPaths('owner')).toThrow('Owner downloads directory is required');
      const result = await owner.surface.hostToolCall(
        'work.create',
        {
          topic: 'topic',
          summary: 'summary',
          set: { title: 'work' },
        },
        'operation-1'
      );
      expect(result.status).toBe('completed');
      expect(embed).toHaveBeenCalled();
      expect(
        owner.database.adapter.prepare('SELECT COUNT(*) AS count FROM embeddings').get()
      ).toEqual({ count: 1 });
    } finally {
      await owner.stop();
    }
  });

  it('lets the owner save a correction under user and connector channel scopes', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-memory-scope-'));
    homes.push(home);
    const nativeSession: NativeSessionHandle = { stop: async () => {} };
    const embed = vi.fn(async () => new Float32Array(1024).fill(0.25));
    const owner = await createOwnerRuntime({
      backend: 'codex',
      model: 'test-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      scopes: [{ kind: 'global', id: 'system' }],
      embedder: { embed },
      nativeSession,
      maxTurns: 20,
      timeout: 1_000,
    });
    try {
      const result = await owner.surface.hostToolCall(
        'memory.save',
        {
          topic: 'owner-correction',
          kind: 'lesson',
          summary: 'The owner correction is durable',
          details: 'The correction was linked to the source evidence.',
          appliesWhen: 'When the owner corrects this procedure',
          scopes: [
            { kind: 'user', id: 'owner' },
            { kind: 'channel', id: 'chatwork' },
          ],
          source: { package: 'standalone', source_type: 'owner-correction' },
        },
        'operation-memory-scope'
      );
      expect(result.status).toBe('completed');
    } finally {
      await owner.stop();
    }
  });
  it('reads report and recording rules from the policy and memory through their procedures', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-report-rules-'));
    homes.push(home);
    const owner = await createOwnerRuntime({
      backend: 'codex',
      model: 'test-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      scopes: [{ kind: 'global', id: 'system' }],
      nativeSession: { stop: async () => {} },
      maxTurns: 20,
      timeout: 1_000,
    });
    try {
      const report = await owner.surface.hostToolCall('help', { topic: 'full-report' }, 'help-1');
      const record = await owner.surface.hostToolCall('help', { topic: 'record' }, 'help-2');
      expect(report.status).toBe('completed');
      expect(record.status).toBe('completed');
      if (report.status !== 'completed' || record.status !== 'completed') return;
      expect(report.data).toContain('Full report');
      expect(report.data).toContain('The owner policy carries the standing report rules');
      expect(report.data).toContain('read situational owner rules on reports with memory.search');
      expect(report.data).not.toContain('<owner_rules>');
      expect(record.data).toContain('The owner policy carries the standing recording rules');
      expect(record.data).toContain('read situational owner rules on recording with memory.search');
      expect(record.data).not.toContain('<owner_rules>');
    } finally {
      await owner.stop();
    }
  });

  it('streams common Telegram progress through the owner mailbox', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-session-start-'));
    homes.push(home);
    // The turn stays open until the first progress edit lands (progress waits 3 s before its
    // first send), so a slow runner cannot end the turn before it.
    let shown!: () => void;
    const firstProgress = new Promise<void>((resolve) => (shown = resolve));
    const progress = vi.fn(async (_ref: string, _text: string) => shown());
    const runTurn = vi.fn<NonNullable<NativeSessionHandle['runTurn']>>(
      async (_content, request) => {
        request?.streamCallbacks?.onInputDispatch?.({
          backend: 'codex',
          sessionId: 'owner-thread',
          inputId: request.nativeInputId!,
        });
        request?.streamCallbacks?.onAccepted?.({
          backend: 'codex',
          sessionId: 'owner-thread',
          turnId: 'turn-1',
        });
        request?.streamCallbacks?.onCommentary?.('public progress note');
        request?.streamCallbacks?.onToolUse?.('memory.search', {});
        await Promise.race([firstProgress, new Promise((resolve) => setTimeout(resolve, 9000))]);
        return { response: '[ack]', modelRunId: 'run-1' } as never;
      }
    );
    const owner = await createOwnerRuntime({
      backend: 'codex',
      model: 'test-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      onCommonProgress: progress,
      commonChannelId: '-100',
      scopes: [{ kind: 'global', id: 'system' }],
      embedder: { embed: async () => new Float32Array(1024).fill(0.25) },
      nativeSession: { stop: async () => {}, runTurn },
      maxTurns: 20,
      timeout: 10_000,
    });
    try {
      owner.intake.acceptOwnerMessage({
        id: 'telegram:-100:11',
        channelKey: '-100',
        occurredAt: Date.now(),
        text: 'hello',
      });
      await vi.waitFor(
        () =>
          expect(progress).toHaveBeenCalledWith(
            'telegram:-100:11',
            expect.stringContaining('Memory search')
          ),
        { timeout: 10_000 }
      );
      expect(progress.mock.calls[0][1]).toContain('public progress note');
    } finally {
      await owner.stop();
    }
  }, 15_000);

  it('starts a session with recent decisions, not the records that amend them', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mama-owner-session-start-'));
    homes.push(home);
    let prompt = '';
    const runTurn = vi.fn<NonNullable<NativeSessionHandle['runTurn']>>(
      async (_content, request) => {
        request?.streamCallbacks?.onInputDispatch?.({
          backend: 'codex',
          sessionId: 'owner-thread',
          inputId: request.nativeInputId!,
        });
        request?.streamCallbacks?.onAccepted?.({
          backend: 'codex',
          sessionId: 'owner-thread',
          turnId: 'turn-1',
        });
        const prepared = await request?.prepareSessionContent?.({
          sessionId: 'owner-thread',
          isNewSession: true,
        });
        prompt = prepared?.map((block) => ('text' in block ? block.text : '')).join('\n') ?? '';
        return { response: '[ack]', modelRunId: 'run-1' } as never;
      }
    );
    const owner = await createOwnerRuntime({
      backend: 'codex',
      model: 'test-model',
      rawPath: join(home, 'raw'),
      databasePath: join(home, 'state.db'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'credential'),
      runtimeRoot: home,
      timeZone: createTimeZoneSetting('UTC'),
      workspaceDir: join(home, 'workspace'),
      ownerPrincipalId: 'owner',
      agentId: 'agent',
      scopes: [{ kind: 'global', id: 'system' }],
      embedder: { embed: async () => new Float32Array(1024).fill(0.25) },
      nativeSession: { stop: async () => {}, runTurn },
      maxTurns: 20,
      timeout: 1_000,
    });
    try {
      const save = async (topic: string) => {
        const saved = await owner.surface.hostToolCall(
          'memory.save',
          {
            topic,
            kind: 'decision',
            summary: `${topic} summary`,
            details: `${topic} details`,
            scopes: [{ kind: 'global', id: 'system' }],
            source: { package: 'standalone', source_type: 'test' },
          },
          `save-${topic}`
        );
        expect(saved).toMatchObject({ status: 'completed' });
        return (saved as { data: { id: string } }).data.id;
      };
      await save('kept-decision');
      const retired = await save('retired-decision');
      const retirement = await owner.surface.hostToolCall(
        'memory.retire',
        { memory_id: retired, status: 'stale', reason: 'no longer true' },
        'retire-decision'
      );
      expect(retirement).toMatchObject({ status: 'completed' });

      owner.intake.acceptOwnerMessage({
        id: 'owner-1',
        channelKey: 'owner-chat',
        occurredAt: Date.now(),
        text: 'hello',
      });
      await vi.waitFor(() => expect(runTurn).toHaveBeenCalledOnce());
      expect(prompt).toContain('kept-decision');
      expect(prompt).not.toContain('retired-decision');
      expect(prompt).not.toContain('no longer true');
    } finally {
      await owner.stop();
    }
  });
});
