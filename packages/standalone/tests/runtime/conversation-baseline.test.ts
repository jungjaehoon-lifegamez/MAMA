/**
 * What each conversation's backend is started with, recorded at the process boundary: the
 * executables on PATH are fakes, everything of MAMA's is real. The recording covers the common
 * session, a person's DM (with and without the owner role), rooms and a personal job, on both
 * backends. A refactor of the conversation module must leave it unchanged.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { delimiter, join } from 'node:path';
import { createPrincipalRepository } from '@jungjaehoon/mama-core';
import {
  MEMBER_CLAUDE_TMP_PARENT,
  MEMBER_ROOM_TMP_PARENT,
} from '../../src/runtime/backend-security.js';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import { createOwnerRuntime } from '../../src/runtime/owner-runtime.js';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';

const COMMON = '-100';
const OTHER_ROOM = '-200';
const PROXY = { httpProxyPort: 4001, socksProxyPort: 4002 };
const roots: string[] = [];
let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  stop = undefined;
  vi.unstubAllEnvs();
  roots.splice(0).forEach((root) => {
    chmodSync(root, 0o700);
    rmSync(root, { recursive: true, force: true });
  });
});

function directory(name: string): string {
  const path = realpathSync(mkdtempSync(join(tmpdir(), name)));
  roots.push(path);
  return path;
}

/** Fakes of the two CLIs: each writes what it was started with and sent, and answers. */
function backendFakes(bin: string, capture: string): void {
  const record = `const record = (entry) => fs.appendFileSync(${JSON.stringify(capture)}, JSON.stringify({ pid: process.pid, ...entry }) + '\\n');
const read = (path) => (fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : null);`;
  writeFileSync(
    join(bin, 'claude'),
    `#!/usr/bin/env node
const fs = require('node:fs');
${record}
const argv = process.argv.slice(2);
const mcp = argv[argv.indexOf('--mcp-config') + 1];
record({ kind: 'spawn', backend: 'claude', argv, cwd: process.cwd(), env: process.env,
  files: { mcp: read(mcp), settings: read('.claude/settings.json'), local: read('.claude/settings.local.json'), git: read('.git/HEAD') } });
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.type !== 'user') return;
  record({ kind: 'turn', content: message.message.content });
  process.stdout.write(line + '\\n');
  process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', result: '[ack]', usage: { input_tokens: 1, output_tokens: 1 } }) + '\\n');
});
`,
    { mode: 0o755 }
  );
  writeFileSync(
    join(bin, 'codex'),
    `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
${record}
const home = process.env.CODEX_HOME;
record({ kind: 'spawn', backend: 'codex', argv: process.argv.slice(2), cwd: process.cwd(), env: process.env,
  files: { config: read(path.join(home, 'config.toml')), auth: read(path.join(home, 'auth.json')), git: read('.git/HEAD') } });
const send = (value) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...value }) + '\\n');
let threads = 0;
let turns = 0;
const thread = (id, params) => ({
  thread: { id, sessionId: 'session', forkedFromId: null, parentThreadId: null, preview: '', ephemeral: false,
    modelProvider: 'openai', createdAt: 1, updatedAt: 1, recencyAt: 1, status: { type: 'idle' }, path: null,
    cwd: params.cwd, cliVersion: '0.144.0', source: 'appServer', threadSource: null, agentNickname: null,
    agentRole: null, gitInfo: null, name: null, turns: [] },
  model: params.model, modelProvider: 'openai', serviceTier: null, cwd: params.cwd, instructionSources: [],
  approvalPolicy: 'never', approvalsReviewer: 'user', reasoningEffort: null,
  sandbox: { type: 'workspaceWrite', writableRoots: [params.cwd], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false },
});
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === 'initialize')
    return send({ id, result: { userAgent: 'fake', codexHome: home, platformFamily: 'unix', platformOs: 'linux' } });
  if (method === 'thread/start') {
    record({ kind: 'thread', params });
    return send({ id, result: thread('thread-' + process.pid + '-' + ++threads, params) });
  }
  if (method !== 'turn/start') return id === undefined ? undefined : send({ id, result: {} });
  const { input, threadId, ...policy } = params;
  record({ kind: 'turn', content: input, policy });
  const turnId = 'turn-' + ++turns;
  const turn = (status, items) => ({ id: turnId, items, itemsView: 'full', status, error: null, startedAt: 1,
    completedAt: status === 'completed' ? 2 : null, durationMs: status === 'completed' ? 1 : null });
  const item = { id: 'final-' + turnId, type: 'agentMessage', phase: 'final_answer', text: '[ack]' };
  send({ id, result: { turn: turn('inProgress', []) } });
  send({ method: 'item/completed', params: { threadId, turnId, item } });
  send({ method: 'turn/completed', params: { threadId, turn: turn('completed', [item]) } });
});
`,
    { mode: 0o755 }
  );
}

type Capture = {
  pid: number;
  kind: 'spawn' | 'thread' | 'turn';
  argv?: string[];
  cwd?: string;
  env?: Record<string, string>;
  files?: Record<string, string | null>;
  params?: unknown;
  content?: unknown;
  policy?: unknown;
};

// Recorded on Linux, where CI runs: macOS adds its own /private/tmp and Library paths.
it.skipIf(process.platform !== 'linux').each(['claude', 'codex'] as const)(
  'starts every kind of conversation on %s with the recorded settings',
  async (backend) => {
    const home = directory('baseline-home-');
    const members = directory('baseline-members-');
    const bin = directory('baseline-bin-');
    const tools = directory('baseline-tools-');
    const capture = join(bin, 'capture.jsonl');
    backendFakes(bin, capture);
    mkdirSync(join(tools, 'v-fixture', 'bin'), { recursive: true });
    for (const name of ['bin/python3', 'pyvenv.cfg', 'fonts.conf', 'soffice'])
      writeFileSync(join(tools, 'v-fixture', name), 'fixture');
    writeFileSync(
      join(tools, 'v-fixture', 'manifest.json'),
      JSON.stringify({ version: 1, soffice: join(tools, 'v-fixture', 'soffice') })
    );
    symlinkSync('v-fixture', join(tools, 'current'));
    const hostPath = `${bin}${delimiter}${process.env.PATH}`;
    vi.stubEnv('PATH', hostPath);
    vi.stubEnv('HOME', home);
    vi.stubEnv('MAMA_DB_PATH', join(home, 'state.db'));
    vi.stubEnv('MAMA_FORCE_TIER_3', 'true');
    // Whatever machine this runs on, no store of its own names a denied path.
    for (const name of [
      'CLAUDE_CONFIG_DIR',
      'CLAUDE_SECURESTORAGE_CONFIG_DIR',
      'GOOGLE_WORKSPACE_CLI_CONFIG_DIR',
      'GOOGLE_WORKSPACE_CLI_CREDENTIALS_FILE',
      'XDG_CONFIG_HOME',
    ]) {
      vi.stubEnv(name, '');
      delete process.env[name];
    }
    vi.stubEnv('FIXTURE_SECRET_TOKEN', 'synthetic');
    const hostEnv = { ...process.env } as Record<string, string>;

    const seed = await openCoreDatabase({ path: join(home, 'state.db') });
    const repository = createPrincipalRepository(seed.adapter);
    repository.ensureOwner({
      principalId: 'owner',
      connector: 'telegram',
      namespace: 'private',
      externalId: '1000',
      now: 1,
    });
    const register = (externalId: string, displayName: string) =>
      repository.registerMember({
        connector: 'telegram',
        namespace: 'private',
        externalId,
        displayName,
        now: 2,
      });
    const lead = register('1001', 'Fixture lead');
    repository.grantRole({ principalId: lead, role: 'owner', now: 2 });
    const member = register('1002', 'Fixture member');
    const suspended = register('1003', 'Fixture suspended');
    repository.suspend(suspended, 3);
    for (const scope of [
      { kind: 'memory', scopeKind: 'project', scopeId: 'fixture-partition' },
      { kind: 'source', connector: 'slack', channelId: 'fixture-channel' },
    ] as const)
      repository.grantScope({
        targetPrincipalId: member,
        ownerPrincipalId: 'owner',
        scope,
        now: 3,
      });
    await seed.close();

    mkdirSync(join(home, 'managed-codex'));
    writeFileSync(join(home, 'managed-codex', 'auth.json'), '{"fixture":"owner-login"}');
    const runtime = await createOwnerRuntime({
      backend,
      model: 'fixture-model',
      effort: 'high',
      databasePath: join(home, 'state.db'),
      rawPath: join(home, 'raw'),
      socketPath: join(home, 'runtime.sock'),
      credentialPath: join(home, 'runtime', 'session-credential'),
      runtimeRoot: home,
      workspaceDir: join(home, 'workspace'),
      memberRoot: members,
      toolsRoot: tools,
      codexHome: join(home, 'managed-codex'),
      replayKeyFile: join(home, 'fixture-replay-key'),
      pluginDir: join(home, '.empty-plugins'),
      ownerPrincipalId: 'owner',
      commonChannelId: COMMON,
      roomChannels: [COMMON, OTHER_ROOM],
      agentId: 'owner-agent',
      scopes: [{ kind: 'project', id: 'fixture-common' }],
      connectors: ['slack', 'trello'],
      timeZone: createTimeZoneSetting('UTC'),
      timeout: 5_000,
      maxTurnMs: 20_000,
      maxTurns: 10,
      runTokenBudget: 1_000_000,
      codexThreadTokenCap: 150_000,
      sandboxNetworkProxy: PROXY,
      outboundAttempts: () => {},
      autonomousWebFetch: ['fixture.example.test'],
      attachmentPorts: { telegram: () => null, downloadsDir: join(home, 'downloads') },
      wiki: { enabled: true, vaultPath: join(home, 'vault'), wikiDir: 'wiki' },
      jev: { keyFile: join(home, 'jev-key'), vocabFile: join(home, 'jev-vocab') },
      ownerDeniedReadPaths: [join(home, 'logs-elsewhere')],
      ownerPolicyProvider: () => ({
        content: 'FIXTURE_OWNER_POLICY',
        fingerprint: 'fixture-policy',
        loaded: true,
      }),
    });
    stop = () => runtime.stop();

    const names: Array<[string, string]> = [
      ...[
        [lead, 'lead'],
        [member, 'member'],
        [suspended, 'suspended'],
      ].flatMap(([id, name]) => {
        const hash = createHash('sha256').update(id!).digest('hex');
        return [
          [id, `<${name}>`],
          [join(MEMBER_CLAUDE_TMP_PARENT, hash.slice(0, 12)), `<dm-tmp>/<${name}>`],
          [join(MEMBER_ROOM_TMP_PARENT, hash.slice(0, 8)), `<room-tmp>/<${name}>`],
        ] as Array<[string, string]>;
      }),
      [members, '<members>'],
      [join(home), '<home>'],
      [tools, '<tools>'],
      [hostPath, '<PATH>'],
      [MEMBER_CLAUDE_TMP_PARENT, '<dm-tmp>'],
      [MEMBER_ROOM_TMP_PARENT, '<room-tmp>'],
      [process.execPath, '<node>'],
      [join(__dirname, '..', '..'), '<standalone>'],
      [`claude-${userInfo().uid}`, 'claude-<uid>'],
      [`mama-office-host-${userInfo().uid}`, 'mama-office-host-<uid>'],
    ];
    const text = (value: string): string => {
      let result = value;
      for (const [from, to] of names) result = result.replaceAll(from, to);
      result = result
        .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, '<uuid>')
        .replace(/\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?/g, '<time>')
        .replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d\b/g, '<clock>')
        // The job is due at the next full hour, so how old its record is depends on the minute.
        .replace(/\(\d+h ago\)/g, '(<age>)');
      // A long text is recorded by its start and its digest.
      return result.length <= 600
        ? result
        : `${result.slice(0, 120)} [${result.length} characters, sha256 ${createHash('sha256').update(result).digest('hex')}]`;
    };
    const normal = (value: unknown, key = ''): unknown => {
      // Action lists by name: their order says nothing, and their descriptions have their own tests.
      if (key === 'MAMA_ALLOWED_ACTIONS') return (JSON.parse(value as string) as string[]).sort();
      if (key === 'dynamicTools')
        return (value as Array<{ name: string }>).map(({ name }) => name).sort();
      if (typeof value === 'string') return text(value);
      if (Array.isArray(value)) return value.map((item) => normal(item));
      if (value && typeof value === 'object')
        return Object.fromEntries(
          Object.entries(value).map(([name, item]) => [text(name), normal(item, name)])
        );
      if (/ProxyPort$/.test(key) && !Object.values(PROXY).includes(value as number))
        return '<a port of its own>';
      return value;
    };
    const describeSpawn = (entry: Capture) => ({
      argv: entry.argv!.map((arg) => (arg.startsWith('{') ? normal(JSON.parse(arg)) : text(arg))),
      cwd: text(entry.cwd!),
      // Only what differs from the host's own environment.
      env: normal(
        Object.fromEntries(
          Object.entries(entry.env!)
            .filter(([name, value]) => hostEnv[name] !== value)
            .sort(([a], [b]) => (a < b ? -1 : 1))
        )
      ),
      secretsPassed: Object.keys(entry.env!).filter((name) => name === 'FIXTURE_SECRET_TOKEN'),
      files: Object.fromEntries(
        Object.entries(entry.files!).map(([name, content]) => [
          name,
          content === null
            ? null
            : name === 'config'
              ? content.trim().split('\n').map(text)
              : content.trim().startsWith('{')
                ? normal(JSON.parse(content))
                : text(content),
        ])
      ),
    });

    const recorded: Record<string, unknown> = {};
    let read = 0;
    const captured = (): Capture[] =>
      existsSync(capture)
        ? readFileSync(capture, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line) as Capture)
        : [];
    const turn = async (name: string, principalId: string, id: string, start: () => unknown) => {
      await start();
      await vi.waitFor(
        () =>
          expect(runtime.runtime.mailbox!.readInput(id, principalId)?.status, name).toBe('acked'),
        { timeout: 10_000 }
      );
      const all = captured();
      const fresh = all.slice(read);
      read = all.length;
      const run = runtime.database.adapter
        .prepare('SELECT agent_id, input_refs_json FROM model_runs ORDER BY rowid DESC LIMIT 1')
        .get() as { agent_id: string; input_refs_json: string };
      const refs = JSON.parse(run.input_refs_json) as Record<string, unknown>;
      recorded[name] = {
        run: normal({
          agentId: run.agent_id,
          principalId: refs.principalId,
          sessionKey: refs.sessionKey,
        }),
        process: fresh.map((entry) =>
          entry.kind === 'spawn'
            ? { spawn: describeSpawn(entry) }
            : entry.kind === 'thread'
              ? { thread: normal(entry.params) }
              : {
                  turn: normal(entry.content),
                  ...(entry.policy ? { policy: normal(entry.policy) } : {}),
                }
        ),
      };
    };
    const message = (channel: string, number: number, sender?: string) => ({
      id: `telegram:${channel}:${number}`,
      channelKey: channel,
      occurredAt: Date.now(),
      text: 'Fixture question',
      ...(sender === undefined ? {} : { senderPrincipalId: sender }),
    });
    const say = (
      name: string,
      principalId: string,
      channel: string,
      number: number,
      options: { sender?: string; room?: string } = {}
    ) => {
      const input = message(channel, number, options.sender);
      const intake =
        principalId === 'owner' ? runtime.intake : runtime.memberIntake(principalId, options.room);
      return turn(name, principalId, input.id, () => intake.acceptOwnerMessage(input));
    };

    await say('common', 'owner', COMMON, 1, { sender: lead });
    await say('common, next turn', 'owner', COMMON, 2, { sender: lead });
    await say('owner-role DM', lead, '1001', 3);
    await say('member DM', member, '1002', 4);
    await say('member DM, next turn', member, '1002', 5);
    await say('member in the common room', member, COMMON, 6, { room: COMMON, sender: member });
    await say('member in another room', member, OTHER_ROOM, 7, {
      room: OTHER_ROOM,
      sender: member,
    });
    await say('owner-role person in another room', lead, OTHER_ROOM, 8, {
      room: OTHER_ROOM,
      sender: lead,
    });
    const access = { ...runtime.surface.ownerAccess, principalId: member };
    const job = await runtime.surface.personalJobs.create(
      { cron: '0 * * * *', timeZone: 'UTC', instruction: 'Fixture personal job' },
      { access, operationId: 'fixture-job' }
    );
    names.unshift([job.id, '<job>']);
    const due = Math.ceil((Date.now() + 1) / 3_600_000) * 3_600_000;
    vi.spyOn(Date, 'now').mockReturnValue(due + 1);
    await turn('personal job', member, `job:${job.id}:${due}`, () =>
      runtime.personalJobs.tick(new Date(due + 1))
    );
    vi.mocked(Date.now).mockRestore();

    await expect(`${JSON.stringify(recorded, null, 2)}\n`).toMatchFileSnapshot(
      `../fixtures/conversations/${backend}.snap`
    );
  },
  60_000
);
