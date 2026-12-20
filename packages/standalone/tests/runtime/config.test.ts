import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  fileDeliveryMessengers,
  loadConfig,
  parseConfig,
  type W1Config,
} from '../../src/runtime/config.js';
import { validateDeliveryRoutes } from '../../src/cli/commands/daemon.js';

let testHome: string;
beforeEach(() => {
  testHome = mkdtempSync(join(tmpdir(), 'report-config-'));
  vi.stubEnv('HOME', testHome);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(testHome, { recursive: true, force: true });
});

it('parses personal models without changing common defaults', () => {
  const input = validConfig();
  const personal = {
    peer: { backend: 'claude', model: 'chat-test', effort: 'low' },
    other: { backend: 'codex', model: 'other-test' },
  };
  const config = parseConfig({ ...input, agent: { ...input.agent, member_models: personal } });
  expect(config.agent.member_models).toEqual(personal);
  expect(config.agent.backend).toBe('codex');
  expect(config.agent.model).toBe('model-under-test');
  expect(parseConfig(input).agent.member_models).toBeUndefined();
});

it.each([
  { peer: { backend: 'other', model: 'fixture' } },
  { peer: { backend: 'codex', model: ' ' } },
  { peer: { backend: 'codex', model: 'fixture', effort: 'urgent' } },
  { peer: { backend: 'codex', model: 'fixture', codex_sandbox: 'danger-full-access' } },
  { owner: { backend: 'claude', model: 'test' } },
  { ' ': { backend: 'claude', model: 'test' } },
  [],
])('rejects an invalid personal model mapping', (member_models) => {
  const input = validConfig();
  expect(() => parseConfig({ ...input, agent: { ...input.agent, member_models } })).toThrow(
    /member_models/
  );
});

function validConfig(): W1Config {
  return {
    version: 1,
    timezone: 'Asia/Seoul',
    agent: {
      backend: 'codex',
      model: 'model-under-test',
      effort: 'high',
      max_turns: 30,
      timeout: 30_000,
      max_turn_ms: 3_600_000,
      run_token_budget: 100,
      codex_thread_token_cap: 150_000,
      codex_home: '/tmp/codex-home',
      codex_cwd: '/tmp/codex-workspace',
      codex_sandbox: 'workspace-write',
      tools: { mcp_config: '/tmp/mcp.json' },
    },
    database: { path: '/tmp/mama-test.db' },
    logging: { level: 'info', file: '/tmp/mama-test.log' },
    telegram: {
      enabled: false,
      allowed_chats: ['-1001'],
      polling: false,
      file_delivery: true,
    },
    discord: { enabled: false, allowed_channels: [], owner_user_ids: [], file_delivery: true },
    slack: { enabled: false, allowed_channels: [], owner_user_ids: [], file_delivery: true },
    delivery: { reports: 'telegram', notifications: 'telegram', security_alerts: 'telegram' },
    jev: {
      enabled: false,
      keyFile: '/tmp/jev-key',
      vocabFile: '/tmp/vocab.json',
    },
    reports: {
      full_report_hours: [8, 13, 18],
      reminder_start_hour: 9,
      reminder_end_hour: 21,
      daily_hour: 23,
    },
  };
}

describe('W1 runtime configuration', () => {
  it('caps a Codex thread at 150,000 tokens unless the config says otherwise', () => {
    const input = validConfig();
    const { codex_thread_token_cap: _cap, ...agent } = input.agent;
    expect(parseConfig({ ...input, agent }).agent.codex_thread_token_cap).toBe(150_000);
    expect(
      parseConfig({ ...input, agent: { ...agent, codex_thread_token_cap: 0 } }).agent
        .codex_thread_token_cap
    ).toBe(0);
    expect(() =>
      parseConfig({ ...input, agent: { ...agent, codex_thread_token_cap: -1 } })
    ).toThrow(/codex_thread_token_cap/);
  });

  it('loads an old live config without tools_root, and validates the shared toolkit boundary', () => {
    const path = join(testHome, 'fixture-config.yaml');
    writeFileSync(path, JSON.stringify(validConfig()));
    expect(loadConfig({ path, home: testHome }).tools_root).toBeUndefined();
    const shared = join(realpathSync(tmpdir()), 'fixture-tools');
    const members = join(realpathSync(tmpdir()), 'fixture-members');
    expect(
      parseConfig(
        { ...validConfig(), tools_root: shared, member_root: members },
        { home: testHome }
      ).tools_root
    ).toBe(shared);
    for (const invalid of [
      'relative',
      '~/.tools',
      testHome,
      join(testHome, '.mama'),
      members,
      join(members, 'tools'),
      realpathSync(tmpdir()),
    ])
      expect(() =>
        parseConfig(
          { ...validConfig(), tools_root: invalid, member_root: members },
          { home: testHome }
        )
      ).toThrow(/tools_root/);
    expect(() =>
      parseConfig(
        { ...validConfig(), tools_root: shared, member_root: join(shared, 'members') },
        { home: testHome }
      )
    ).toThrow(/tools_root/);
    const alias = join(testHome, 'home-alias');
    symlinkSync(testHome, alias);
    expect(() =>
      parseConfig({ ...validConfig(), tools_root: join(alias, 'tools') }, { home: testHome })
    ).toThrow(/tools_root/);
  });
  it.each([[], ['legacy-owner'], null])(
    'refuses deprecated Telegram owner identities before returning a config (%j)',
    (ownerIds) => {
      const path = join(testHome, 'config.yaml');
      writeFileSync(
        path,
        JSON.stringify({
          ...validConfig(),
          telegram: { ...validConfig().telegram, owner_user_ids: ownerIds },
        })
      );
      expect(() => loadConfig({ path, home: testHome })).toThrow(
        /telegram\.owner_user_ids.*mama register-owner/
      );
    }
  );

  it('accepts member_root outside HOME and rejects relative or overlapping roots', () => {
    const root = join(realpathSync(tmpdir()), 'fixture-members-root');
    expect(parseConfig({ ...validConfig(), member_root: root }).member_root).toBe(root);
    expect(parseConfig(validConfig()).member_root).toBeUndefined();
    for (const invalid of [
      'relative',
      '~/.members',
      testHome,
      join(testHome, 'members'),
      tmpdir(),
    ]) {
      expect(() => parseConfig({ ...validConfig(), member_root: invalid })).toThrow(/member_root/);
    }
  });

  it('reads agent.max_turn_ms, defaulting to an hour, and refuses zero', () => {
    const base = validConfig();
    const { max_turn_ms: _unset, ...agent } = base.agent;
    expect(parseConfig({ ...base, agent }).agent.max_turn_ms).toBe(3_600_000);
    expect(
      parseConfig({ ...base, agent: { ...agent, max_turn_ms: 1_200_000 } }).agent
    ).toMatchObject({ timeout: 30_000, max_turn_ms: 1_200_000 });
    expect(() => parseConfig({ ...base, agent: { ...agent, max_turn_ms: 0 } })).toThrow(
      'agent.max_turn_ms must be an integer >= 1'
    );
  });

  it.each(['fixture-obsolete', '', null])(
    'rejects telegram.token without echoing it %#',
    (token) => {
      const path = join(testHome, 'config.yaml');
      const base = validConfig();
      writeFileSync(path, JSON.stringify({ ...base, telegram: { ...base.telegram, token } }));
      expect(() => loadConfig({ path })).toThrow(
        'run mama secret set MAMA_TELEGRAM_TOKEN and remove telegram.token'
      );
    }
  );

  it('does not include YAML source snippets in syntax errors', () => {
    const path = join(testHome, 'config.yaml');
    writeFileSync(path, 'telegram: [fixture-obsolete\n');
    let message = '';
    try {
      loadConfig({ path });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/Cannot load config/);
    expect(message.includes('fixture-obsolete')).toBe(false);
  });
  it('defaults report hours and accepts custom KST hours through YAML without ignoring them', () => {
    const { reports, ...base } = validConfig();
    expect(parseConfig(base).reports).toEqual(reports);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const path = join(testHome, 'config.yaml');
    writeFileSync(
      path,
      JSON.stringify({
        ...base,
        reports: { full_report_hours: [0, 23], reminder_start_hour: 1, reminder_end_hour: 22 },
      })
    );
    expect(loadConfig({ path }).reports).toEqual({
      full_report_hours: [0, 23],
      reminder_start_hour: 1,
      reminder_end_hour: 22,
      daily_hour: 23,
    });
    expect(warn).not.toHaveBeenCalled();
    expect(parseConfig({ ...base, reports: { full_report_hours: [] } }).reports).toEqual({
      ...reports,
      full_report_hours: [],
    });
  });

  it('defaults timezone to the machine zone and validates an explicit IANA zone', () => {
    const { timezone: _timezone, ...base } = validConfig();
    expect(parseConfig(base).timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(parseConfig({ ...base, timezone: 'America/Los_Angeles' }).timezone).toBe(
      'America/Los_Angeles'
    );
    expect(() => parseConfig({ ...base, timezone: 'Invalid/Zone' })).toThrow(
      'timezone "Invalid/Zone" is not a valid IANA time zone'
    );
  });

  it.each([
    null,
    { full_report_hours: '8,13,18' },
    { full_report_hours: [24] },
    { full_report_hours: [-1] },
    { full_report_hours: [8.5] },
    { full_report_hours: ['8'] },
    { full_report_hours: null },
    { reminder_start_hour: -1 },
    { reminder_end_hour: 24 },
    { reminder_start_hour: 1.5 },
    { reminder_end_hour: null },
    { reminder_start_hour: 22, reminder_end_hour: 9 },
  ])('rejects invalid report hours: %j', (reports) => {
    expect(() => parseConfig({ ...validConfig(), reports })).toThrow(/reports/);
  });

  it('projects the approved YAML fields without retaining retired sections', () => {
    const parsed = parseConfig(validConfig());

    expect(parsed).toEqual(validConfig());
    expect(parsed).not.toHaveProperty('roles');
    expect(parsed).not.toHaveProperty('multi_agent');
  });

  it('reads the owner turn limit and still rejects invalid W1 fields', () => {
    expect(parseConfig({ ...validConfig(), multi_agent: {} })).toMatchObject(validConfig());
    expect(
      parseConfig({
        ...validConfig(),
        agent: { ...validConfig().agent, max_turns: 2 },
      })
    ).toMatchObject({ agent: { max_turns: 2 } });
    expect(() =>
      parseConfig({
        ...validConfig(),
        agent: { ...validConfig().agent, timeout: 0 },
      })
    ).toThrow(/agent\.timeout/);
  });

  it('polls Telegram when telegram.polling is absent, as the owner config has it', () => {
    const base = validConfig();
    const { polling: _polling, ...telegramWithoutPolling } = base.telegram;
    const parsed = parseConfig({ ...base, telegram: telegramWithoutPolling });
    expect(parsed.telegram.polling).toBe(true);
    expect(
      parseConfig({ ...base, telegram: { ...telegramWithoutPolling, polling: false } }).telegram
        .polling
    ).toBe(false);
  });

  it('keeps file delivery on unless a messenger section turns it off', () => {
    const base = validConfig();
    const { file_delivery: _fileDelivery, ...telegram } = base.telegram;
    expect(parseConfig({ ...base, telegram }).telegram.file_delivery).toBe(true);
    expect(
      parseConfig({ ...base, telegram: { ...telegram, file_delivery: false } }).telegram
        .file_delivery
    ).toBe(false);
    expect(() =>
      parseConfig({ ...base, slack: { ...base.slack, file_delivery: 'off' } as never })
    ).toThrow(/slack\.file_delivery must be boolean/);
  });

  it('delivers files only through enabled messengers that keep file delivery on', () => {
    const base = validConfig();
    const discord = {
      enabled: true,
      owner_channel_id: 'c',
      allowed_channels: ['c'],
      owner_user_ids: ['u'],
    };
    const telegram = { ...base.telegram, enabled: true, owner_chat_id: '-1001' };
    expect(fileDeliveryMessengers(parseConfig(base))).toEqual([]);
    expect(fileDeliveryMessengers(parseConfig({ ...base, telegram, discord }))).toEqual([
      'telegram',
      'discord',
    ]);
    expect(
      fileDeliveryMessengers(
        parseConfig({ ...base, telegram, discord: { ...discord, file_delivery: false } })
      )
    ).toEqual(['telegram']);
  });

  it('requires an allowlisted owner chat when Telegram is enabled', () => {
    const base = validConfig();
    expect(() => parseConfig({ ...base, telegram: { ...base.telegram, enabled: true } })).toThrow(
      /telegram\.owner_chat_id is required/
    );
    expect(() =>
      parseConfig({
        ...base,
        telegram: { ...base.telegram, enabled: true, owner_chat_id: '-1002' },
      })
    ).toThrow(/telegram\.owner_chat_id must be listed in telegram\.allowed_chats/);
    expect(
      parseConfig({
        ...base,
        telegram: { ...base.telegram, enabled: true, owner_chat_id: '-1001' },
      }).telegram.owner_chat_id
    ).toBe('-1001');
  });

  it.each(['100', '0', '-0', 'chat-test', '-100abc', '-01'])(
    'refuses a non-group Telegram common destination through loadConfig: %s',
    (ownerChatId) => {
      for (const enabled of [true, false]) {
        const path = join(testHome, 'config.yaml');
        writeFileSync(
          path,
          JSON.stringify({
            ...validConfig(),
            telegram: { enabled, owner_chat_id: ownerChatId, allowed_chats: [ownerChatId] },
          })
        );
        expect(() => loadConfig({ path, home: testHome })).toThrow(
          /telegram\.owner_chat_id.*group or supergroup.*negative.*private chats.*personal intake/
        );
      }
    }
  );

  it.each(['-100', '-100100'])(
    'loads a group or supergroup Telegram common destination: %s',
    (ownerChatId) => {
      const path = join(testHome, 'config.yaml');
      writeFileSync(
        path,
        JSON.stringify({
          ...validConfig(),
          telegram: { enabled: true, owner_chat_id: ownerChatId, allowed_chats: [ownerChatId] },
        })
      );
      expect(loadConfig({ path, home: testHome }).telegram.owner_chat_id).toBe(ownerChatId);
    }
  );

  it('validates Discord and Slack owner destinations and delivery route names', () => {
    const base = validConfig();
    expect(() => parseConfig({ ...base, discord: { enabled: true } })).toThrow(
      /discord.owner_channel_id/
    );
    expect(() =>
      parseConfig({
        ...base,
        slack: { enabled: true, owner_channel_id: 'c', allowed_channels: ['c'] },
      })
    ).toThrow(/slack.owner_user_ids/);
    expect(
      parseConfig({
        ...base,
        discord: {
          enabled: true,
          owner_channel_id: 'c',
          allowed_channels: ['c'],
          owner_user_ids: ['u'],
        },
        delivery: { reports: 'discord', notifications: 'telegram', security_alerts: 'slack' },
      }).delivery
    ).toEqual({ reports: 'discord', notifications: 'telegram', security_alerts: 'slack' });
    expect(() =>
      parseConfig({
        ...base,
        delivery: { reports: 'email', notifications: 'telegram', security_alerts: 'telegram' },
      })
    ).toThrow(/delivery.reports/);
    expect(
      parseConfig({ ...base, delivery: { interrupted_notice: 'Interrupted; please resend.' } })
        .delivery
    ).toMatchObject({ reports: 'telegram', interrupted_notice: 'Interrupted; please resend.' });
    expect(() => parseConfig({ ...base, delivery: { interrupted_notice: ' ' } })).toThrow(
      /delivery.interrupted_notice/
    );
    expect(
      parseConfig({
        ...base,
        delivery: { progress_text: { working: 'Busy', tools: { 'memory.search': 'Recall' } } },
      }).delivery?.progress_text
    ).toEqual({ working: 'Busy', tools: { 'memory.search': 'Recall' } });
    expect(() => parseConfig({ ...base, delivery: { progress_text: { workng: 'Busy' } } })).toThrow(
      /delivery.progress_text.workng is not a progress text key/
    );
    expect(() =>
      parseConfig({ ...base, delivery: { progress_text: { tools: { 'drive.read': '' } } } })
    ).toThrow(/delivery.progress_text.tools.drive.read must be nonblank/);
  });

  it('reads Drive delivery with the readers the owner names, and refuses a bad reader', () => {
    const base = validConfig();
    const drive = { folder: 'folder_test_0123456789', readers: [{ domain: 'example.test' }] };
    expect(parseConfig({ ...base, delivery: { ...base.delivery, drive } }).delivery?.drive).toEqual(
      drive
    );
    expect(parseConfig(base).delivery?.drive).toBeUndefined();
    const bad = (value: unknown) =>
      parseConfig({ ...base, delivery: { ...base.delivery, drive: value } as never });
    expect(() => bad({ folder: 'x', readers: drive.readers })).toThrow(/delivery.drive.folder/);
    expect(() => bad({ folder: drive.folder, readers: [] })).toThrow(/at least one reader/);
    expect(() => bad({ folder: drive.folder, readers: [{ domain: 'a', user: 'b@c.d' }] })).toThrow(
      /exactly one of domain, group or user/
    );
    expect(() => bad({ folder: drive.folder, readers: [{ user: 'not-an-email' }] })).toThrow(
      /readers\[0\].user must be an email address/
    );
  });

  it('fails startup when a delivery route names a disabled or unconfigured messenger', () => {
    const base = validConfig();
    expect(() => validateDeliveryRoutes(base)).toThrow(/delivery.reports targets telegram/);
    const telegram = {
      ...base,
      telegram: { ...base.telegram, enabled: true, owner_chat_id: '-1001' },
    };
    expect(() => validateDeliveryRoutes(telegram)).not.toThrow();
    expect(() =>
      validateDeliveryRoutes({
        ...telegram,
        delivery: { ...telegram.delivery!, notifications: 'discord' },
      })
    ).toThrow(/delivery.notifications targets discord/);
    // The notice text is not a route: a configured notice must not fail startup.
    expect(() =>
      validateDeliveryRoutes({
        ...telegram,
        delivery: { ...telegram.delivery!, interrupted_notice: 'Interrupted; please resend.' },
      })
    ).not.toThrow();
  });

  it('loads YAML from an explicit path and fails on a missing required section', () => {
    const root = mkdtempSync(join(tmpdir(), 'mama-config-'));
    try {
      const path = join(root, 'config.yaml');
      writeFileSync(
        path,
        `version: 1\nagent:\n  backend: codex\n  model: test\n  max_turns: 20\n  timeout: 1000\ndatabase:\n  path: ${join(root, 'db.sqlite')}\nlogging:\n  level: info\n  file: ${join(root, 'mama.log')}\n`
      );
      expect(loadConfig({ path })).toMatchObject({
        version: 1,
        agent: {
          backend: 'codex',
          model: 'test',
          effort: 'medium',
          max_turns: 20,
          run_token_budget: 0,
          codex_thread_token_cap: 150_000,
        },
      });

      writeFileSync(
        path,
        `version: 1\nagent: {}\ndatabase:\n  path: ${join(root, 'db.sqlite')}\nlogging:\n  level: info\n  file: ${join(root, 'mama.log')}\n`
      );
      expect(() => loadConfig({ path })).toThrow(/agent\.backend/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('resolves product-owned home-relative paths before the core boundary', () => {
    const root = mkdtempSync(join(tmpdir(), 'mama-config-home-'));
    try {
      const path = join(root, 'config.yaml');
      writeFileSync(
        path,
        'version: 1\nagent:\n  backend: codex\n  model: test\n  max_turns: 20\n  timeout: 1000\ndatabase:\n  path: ~/.data/memory.db\nlogging:\n  level: info\n  file: ~/.data/mama.log\n'
      );
      expect(loadConfig({ path, home: root })).toMatchObject({
        database: { path: join(root, '.data/memory.db') },
        logging: { file: join(root, '.data/mama.log') },
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('supplies the owner-configured Jev key and vocabulary paths without reading either file', () => {
    const root = mkdtempSync(join(tmpdir(), 'mama-config-jev-'));
    try {
      const parsed = parseConfig({ ...validConfig(), jev: undefined }, { home: root });
      expect(parsed.jev).toEqual({
        enabled: false,
        keyFile: join(root, '.mama/jev-key'),
        vocabFile: join(root, '.mama/backfill/vocab.json'),
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('agent.autonomous_web_fetch', () => {
  it('reads listed hosts in lower case, allows *, and refuses URLs and other shapes', () => {
    const withHosts = (hosts: unknown) =>
      parseConfig(
        { ...validConfig(), agent: { ...validConfig().agent, autonomous_web_fetch: hosts } },
        { home: testHome }
      ).agent.autonomous_web_fetch;
    expect(
      parseConfig(validConfig(), { home: testHome }).agent.autonomous_web_fetch
    ).toBeUndefined();
    expect(withHosts(['Stat.go.jp', ' exchange-rates.org '])).toEqual([
      'stat.go.jp',
      'exchange-rates.org',
    ]);
    expect(withHosts(['*'])).toEqual(['*']);
    expect(withHosts([])).toEqual([]);
    for (const invalid of [
      'stat.go.jp',
      ['https://stat.go.jp'],
      ['stat.go.jp/data'],
      ['*.stat.go.jp'],
      [''],
      [3],
    ])
      expect(() => withHosts(invalid)).toThrow(/autonomous_web_fetch/);
  });
});
