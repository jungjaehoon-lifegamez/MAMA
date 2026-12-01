// Run against an isolated installation: build core and standalone, put agy on PATH,
// and sign in to the managed CLI home at <root>/runtime/antigravity-home.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createOwnerRuntime } from '../packages/standalone/dist/runtime/owner-runtime.js';
import { createTimeZoneSetting } from '../packages/standalone/dist/runtime/timezone.js';

const root = resolve(process.argv[2] ?? (await mkdtemp(join(tmpdir(), 'mama-agy-owner-'))));
const workspaceDir = join(await realpath(root), 'workspace');
await mkdir(join(workspaceDir, '.git'), { recursive: true });
const head = join(workspaceDir, '.git', 'HEAD');
try {
  await writeFile(head, 'ref: refs/heads/main\n', { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  assert.equal(await readFile(head, 'utf8'), 'ref: refs/heads/main\n');
}
const state = await mkdtemp(join(tmpdir(), 'agy-answer-'));
const expected = randomUUID();
const topic = 'packaging review';
let completed;
let resolveDelivery;
let rejectDelivery;
const delivered = new Promise((resolve, reject) => {
  resolveDelivery = resolve;
  rejectDelivery = reject;
});
const owner = await createOwnerRuntime({
  backend: 'antigravity',
  model: process.argv[3] ?? 'gemini-4-hydrogen-low',
  workspaceDir,
  runtimeRoot: root,
  databasePath: join(state, 'probe.db'),
  rawPath: join(state, 'raw'),
  socketPath: join(state, 'runtime.sock'),
  credentialPath: join(state, 'runtime', 'session-credential'),
  ownerPrincipalId: 'fixture-owner',
  agentId: 'fixture-agent',
  scopes: [{ kind: 'project', id: 'fixture' }],
  embedder: { embed: async () => new Float32Array(1024).fill(0.25) },
  timeZone: createTimeZoneSetting('UTC'),
  maxTurns: 12,
  timeout: 120000,
  onOwnerResult: (row, result) => {
    completed = { row, result };
  },
  onStimulusDelivered: () => resolveDelivery(completed),
  onStimulusFailed: (_row, reason) => rejectDelivery(new Error(reason)),
  onStimulusUncertain: (_row, reason) => rejectDelivery(new Error(String(reason))),
});
let timer;
try {
  const created = await owner.surface.hostToolCall(
    'work.create',
    {
      topic,
      summary: 'Approved packaging proof ' + expected,
      set: { title: topic },
    },
    'op-' + randomUUID()
  );
  assert.equal(created.status, 'completed');
  owner.intake.acceptOwnerMessage({
    id: 'fixture-' + randomUUID(),
    channelKey: 'fixture-common',
    occurredAt: Date.now(),
    text: "What was the approved packaging proof code? Call the MAMA code_act tool with return await work.list({view:'items',text:'packaging review'}), then quote the exact code from the work summary.",
  });
  const { result } = await Promise.race([
    delivered,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Owner delivery timed out')), 150000);
    }),
  ]);
  assert.ok(result.response.includes(expected), 'Owner reply missing stored work evidence');
  const db = owner.database.adapter;
  const run = db
    .prepare('SELECT model_provider,status FROM model_runs WHERE model_run_id=?')
    .get(result.modelRunId);
  assert.equal(run?.model_provider, 'antigravity');
  assert.equal(run?.status, 'committed');
  const traces = db
    .prepare('SELECT DISTINCT tool_name FROM tool_traces WHERE model_run_id=?')
    .all(result.modelRunId);
  assert.ok(
    traces.some((row) => row.tool_name.startsWith('work.')),
    'Missing work action in model run trace'
  );
  console.log('Owner answer, committed run and work action trace verified');
} finally {
  clearTimeout(timer);
  await owner.stop();
  console.log('Synthetic readback directory', state);
}
