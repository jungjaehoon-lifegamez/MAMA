// The model and Telegram sender are deterministic. Each backend uses its real host tool route,
// SQLite records and persistent board store. No provider login or external delivery is involved.
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  beginModelRun,
  commitModelRun,
  createKnowledge,
  failModelRun,
} from '@jungjaehoon/mama-core';
import { appendObservationVersion } from '@jungjaehoon/mama-core/knowledge';
import type { Client } from '@jungjaehoon/mama-core/client/client';
import type { IModelRunner, BackendType } from '@jungjaehoon/mama-core/runtime/drivers/types';
import { SessionPool } from '@jungjaehoon/mama-core/runtime/session-pool';
import { createActionSurface } from '../../src/runtime/action-surface.js';
import { handleRequest } from '../../src/runtime/action-mcp-server.js';
import { callerHookOutput } from '../../src/runtime/claude-caller-hook.js';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import { createNativeSession, type NativeSession } from '../../src/runtime/native-session.js';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';
import { createPersistentReportStore } from '../../src/api/report-persistence.js';

async function fixture(backend: BackendType, root: string) {
  const db = await openCoreDatabase({ path: join(root, 'state.db') });
  const pool = new SessionPool();
  const workspace = join(root, 'workspace');
  const knowledge = createKnowledge({ adapter: db.adapter, embedder: null });
  const reportPath = join(root, 'report.json');
  const sendFile = vi.fn(async (path: string, caption: string | undefined, operationId: string) => {
    const bytes = readFileSync(path);
    writeFileSync(
      join(root, 'delivered'),
      JSON.stringify({ bytes: bytes.toString(), caption, operationId })
    );
    return { messageId: 41, sentAs: 'document' as const, size: bytes.length };
  });
  const surface = createActionSurface({
    runtimeRoot: root,
    configPath: join(root, 'config.yaml'),
    ownerPrincipalId: 'owner',
    agentId: 'fixture',
    knowledge,
    adapter: db.adapter,
    timeZone: createTimeZoneSetting('UTC'),
    isOwnerMessageTurn: () => true,
    reportStore: createPersistentReportStore({ filePath: reportPath }),
    attachmentPorts: { workspaceDir: workspace, telegram: () => ({ sendFile }) },
  });
  let session: NativeSession;
  let script: string;
  let sequence = 0;
  const nativeId = randomUUID();
  const model = {
    backendType: backend,
    prompt: async (_content, callbacks, options) => {
      const callId = nativeId + '-call-' + ++sequence;
      let answer: string;
      callbacks?.onInputDispatch?.({
        backend,
        sessionId: nativeId,
        inputId: options!.nativeInputId!,
      });
      const input = { code: script };
      if (backend === 'codex') {
        const result = await options!.hostToolBridge!.execute({ callId, name: 'code_act', input });
        expect(result.isError, result.content).not.toBe(true);
        answer = result.content;
        expect(result.content).not.toContain('"success":false');
      } else {
        const args =
          backend === 'claude'
            ? callerHookOutput({ session_id: nativeId, tool_use_id: callId, tool_input: input })
                .hookSpecificOutput.updatedInput
            : input;
        const client = {
          call: (call) =>
            session.callAction({ ...call, operationId: callId }, call.session!.nativeCaller!),
        } as Client;
        const response = await handleRequest(
          {
            jsonrpc: '2.0',
            id: callId,
            method: 'tools/call',
            params: {
              name: 'code_act',
              arguments: args,
              ...(backend === 'antigravity'
                ? {
                    _meta: {
                      'antigravity.google/root_conversation_id': nativeId,
                      'antigravity.google/conversation_id': nativeId,
                      progressToken: callId,
                    },
                  }
                : {}),
            },
          },
          { client, backend }
        );
        expect(response?.result, JSON.stringify(response)).not.toHaveProperty('isError', true);
        answer = (response!.result as { content: { text: string }[] }).content[0].text;
      }
      return {
        response: answer,
        session_id: nativeId,
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    },
    stop: vi.fn(),
  } as IModelRunner;
  session = createNativeSession({
    backend,
    model: 'fixture-model',
    workspaceDir: workspace,
    runtimeRoot: root,
    actionSurface: surface,
    timeout: 5000,
    maxTurns: 3,
    sessionPool: pool,
    createAgent: () => model,
    modelRun: {
      begin: async () =>
        beginModelRun(db.adapter, { model_id: 'fixture-model', model_provider: backend })
          .model_run_id,
      commit: async (id, summary) => {
        commitModelRun(db.adapter, id, summary);
      },
      fail: async (id, summary) => {
        failModelRun(db.adapter, id, summary);
      },
    },
  });
  return {
    knowledge,
    surface,
    sendFile,
    adapter: db.adapter,
    async turn(text: string, code: string) {
      script = code;
      return session.runTurn([{ type: 'text', text }], {
        sessionKey: 'owner:runtime',
        sourceMessageRef: 'fixture-source-' + sequence,
        nativeInputId: nativeId + '-input-' + sequence,
      });
    },
    async close() {
      await session.stop();
      pool.dispose();
      await db.close();
    },
  };
}

describe('owner business actions across native backends', () => {
  const homes: string[] = [];
  afterEach(() => {
    for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
  });
  it.each(['claude', 'codex', 'antigravity'] as const)(
    '%s carries a corrected assignment into task history, the board, a report and one file delivery',
    async (backend) => {
      const home = mkdtempSync(join(tmpdir(), 'owner-business-'));
      homes.push(home);
      const file = join(home, 'workspace', 'files', 'draft.txt');
      mkdirSync(join(home, 'workspace', 'files'), { recursive: true });
      writeFileSync(file, 'synthetic revision 2');
      const f = await fixture(backend, home);
      const correction = 'Correction: role-b has the draft. The checklist stays with role-a.';
      let correctionRef: string;
      try {
        correctionRef = appendObservationVersion(f.adapter, {
          source: 'chat',
          sourceType: 'message',
          sourceId: 'fixture-correction',
          body: correction,
          sourceAt: 1_000,
          observedAt: 1_001,
          contentHash: createHash('sha256').update(correction).digest('hex'),
          producerVersionId: '1',
        }).observationId;
        await f.turn(
          'Track the draft and the checklist separately.',
          `
        await work.create({topic: "draft", summary: "Draft assigned", set: {title: "Draft", assignee: "role-a"}});
        await work.create({topic: "checklist", summary: "Checklist assigned", set: {title: "Checklist", assignee: "role-a"}});
      `
        );
        const records = f.knowledge.readWork({ history: 'all' }, f.surface.ownerAccess).items;
        expect(records).toHaveLength(2);
        const draft = records.find((item) => item.values.title === 'Draft')!;
        const id = JSON.stringify(draft.commitmentId);
        await f.turn(
          correction,
          `
        await work.revise({commitmentId: ${id}, expectedRevision: 1, sourceRefs: [${JSON.stringify(correctionRef)}], summary: "Owner corrected draft assignment", set: {assignee: "role-b", latestEvent: "Owner corrected draft assignment"}});
      `
        );
        await f.turn(
          'Publish the draft assignment and send its updated file.',
          `
        const { tasks } = await work.list({view: 'detail', ids: [${id}]});
        const caption = 'Draft assigned to ' + tasks[0].assignee;
        const html = '<div class="report-card">' + caption + '</div>';
        await report.publish({slots: { briefing: html, pipeline: html }});
        const receipt = await callTool('deliver.telegram.file', {path: 'files/draft.txt', caption});
        if (receipt.messageId !== 41) throw Error('Delivery receipt missing');
      `
        );
        expect(f.sendFile).toHaveBeenCalledTimes(1);
        expect(JSON.parse(readFileSync(join(home, 'delivered'), 'utf8'))).toEqual({
          bytes: 'synthetic revision 2',
          caption: 'Draft assigned to role-b',
          operationId: expect.any(String),
        });
      } finally {
        await f.close();
      }
      const reopened = await fixture(backend, home);
      try {
        const tasks = reopened.knowledge.readWork(
          { history: 'all' },
          reopened.surface.ownerAccess
        ).items;
        expect(tasks.find((task) => task.values.title === 'Draft')).toMatchObject({
          revision: 2,
          values: { assignee: 'role-b' },
          history: [
            expect.objectContaining({ revision: 1, set: { title: 'Draft', assignee: 'role-a' } }),
            expect.objectContaining({
              revision: 2,
              set: { assignee: 'role-b', latestEvent: 'Owner corrected draft assignment' },
            }),
          ],
        });
        expect(tasks.find((task) => task.values.title === 'Checklist')).toMatchObject({
          revision: 1,
          values: { assignee: 'role-a' },
        });
        const corrected = tasks.find((task) => task.values.title === 'Draft')!;
        const evidence = reopened.adapter
          .prepare('SELECT source_refs_json FROM decisions WHERE id = ?')
          .get(corrected.history![1].recordRef.id) as { source_refs_json: string };
        expect(JSON.parse(evidence.source_refs_json)).toEqual([correctionRef!]);
        const id = JSON.stringify(corrected.commitmentId);
        const answer = await reopened.turn(
          'Who has the draft, what changed, and what did the report and board show?',
          `
          const { tasks } = await work.list({view: 'detail', ids: [${id}]});
          const briefing = await report.read({slot: 'briefing', format: 'text'});
          const board = await report.read({slot: 'pipeline', format: 'text'});
          return [tasks[0].assignee, tasks[0].history[0].set.latestEvent, briefing.content, board.content, tasks[0].history[0].recordRef.id].join(' / ');
        `
        );
        expect(answer.response).toContain(
          'role-b / Owner corrected draft assignment / Draft assigned to role-b / Draft assigned to role-b / ' +
            corrected.history![1].recordRef.id
        );
        expect(reopened.sendFile).not.toHaveBeenCalled();
      } finally {
        await reopened.close();
      }
    }
  );
});
