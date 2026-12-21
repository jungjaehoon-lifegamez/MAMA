import { validateMemberRoot } from './member-paths.js';
import { validateToolsRoot } from './tools-paths.js';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import * as yaml from 'js-yaml';

export type RuntimeBackend = 'claude' | 'codex';
export type RuntimeEffort = 'low' | 'medium' | 'high' | 'max' | 'xhigh';
export type RuntimeSandbox = 'read-only' | 'workspace-write' | 'danger-full-access';

export interface MemberModel {
  backend: RuntimeBackend;
  model: string;
  effort?: RuntimeEffort;
}

export interface W1AgentConfig {
  /** Internal member principal id to personal session model. Shared rooms retain agent defaults. */
  member_models?: Record<string, MemberModel>;
  backend: RuntimeBackend;
  model: string;
  effort: RuntimeEffort;
  max_turns: number;
  /** How long a turn may go without progress, in ms; progress restarts it. */
  timeout: number;
  /** The longest one turn may run in all, in ms. */
  max_turn_ms: number;
  run_token_budget: number;
  /**
   * A Codex thread whose last model call read more input tokens than this starts over with a
   * new thread; 0 turns the cap off. Default 150,000 (owner, 2026-12-20).
   */
  codex_thread_token_cap: number;
  codex_home?: string;
  codex_cwd?: string;
  codex_sandbox?: RuntimeSandbox;
  tools?: { mcp_config?: string };
  /**
   * Hosts a turn with no person in it may WebFetch; `*` allows every host (owner, 2026-10-15).
   * Turns where a person speaks keep WebFetch; every turn keeps WebSearch.
   */
  autonomous_web_fetch?: string[];
}

export interface W1TelegramConfig {
  enabled: boolean;
  owner_chat_id?: string;
  allowed_chats: string[];
  polling: boolean;
  /** Whether the owner agent may send files through Telegram; on unless turned off. */
  file_delivery: boolean;
}

export interface W1MessengerConfig {
  enabled: boolean;
  owner_channel_id?: string;
  allowed_channels: string[];
  owner_user_ids: string[];
  /** Whether the owner agent may send files through this messenger; on unless turned off. */
  file_delivery: boolean;
}
export type MessengerName = 'telegram' | 'discord' | 'slack';
/** Who may read a file delivered to Drive: a Workspace domain, a Google group or one account. */
export type DriveReader = { domain: string } | { group: string } | { user: string };

/** Large files go to a Drive folder the owner names, readable by the readers the owner names. */
export interface W1DriveDeliveryConfig {
  folder: string;
  readers: DriveReader[];
}

export interface W1DeliveryConfig {
  reports: MessengerName;
  notifications: MessengerName;
  security_alerts: MessengerName;
  drive?: W1DriveDeliveryConfig;
  /** What the owner is told when a turn on their message was cut off, in the owner's words. */
  interrupted_notice?: string;
  /** Telegram progress wording in the owner's words, over the English defaults. */
  progress_text?: Partial<Record<ProgressTextKey, string>> & { tools?: Record<string, string> };
}

export interface W1WikiConfig {
  enabled: boolean;
  vaultPath?: string;
  wikiDir?: string;
}

export interface W1JevConfig {
  /** The owner's choice to let the agent call judge; everything works without it. */
  enabled: boolean;
  keyFile: string;
  vocabFile: string;
}

export interface W1ReportsConfig {
  full_report_hours: number[];
  reminder_start_hour: number;
  reminder_end_hour: number;
  /** The hour the day's daily wiki page is written; used only with the wiki enabled. */
  daily_hour: number;
}

export interface W1Config {
  version: 1;
  timezone: string;
  member_root?: string;
  tools_root?: string;
  agent: W1AgentConfig;
  database: { path: string };
  logging: { level: 'debug' | 'info' | 'warn' | 'error'; file: string };
  telegram: W1TelegramConfig;
  discord?: W1MessengerConfig;
  slack?: W1MessengerConfig;
  delivery?: W1DeliveryConfig;
  jev: W1JevConfig;
  reports: W1ReportsConfig;
  wiki?: W1WikiConfig;
}

export interface LoadConfigOptions {
  path?: string;
  configPath?: string;
  home?: string;
  /** Receives the setting names MAMA ignores; the default prints them on stderr. */
  onIgnored?: (names: readonly string[]) => void;
}

export interface ParseConfigOptions {
  home?: string;
}

interface ParseState {
  readonly ignored: string[];
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export const CONFIG_KEYS = [
  'version',
  'timezone',
  'member_root',
  'tools_root',
  'agent',
  'database',
  'logging',
  'telegram',
  'discord',
  'slack',
  'delivery',
  'jev',
  'wiki',
  'reports',
] as const;
const AGENT_KEYS = [
  'member_models',
  'backend',
  'model',
  'effort',
  'max_turns',
  'timeout',
  'max_turn_ms',
  'run_token_budget',
  'codex_thread_token_cap',
  'codex_home',
  'codex_cwd',
  'codex_sandbox',
  'tools',
  'autonomous_web_fetch',
] as const;

function object(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ConfigError(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function collectIgnoredKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  state: ParseState
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) state.ignored.push(path === '' ? key : `${path}.${key}`);
  }
}

function warnIgnored(names: readonly string[]): void {
  if (names.length > 0) console.warn(`ignored in W1: ${names.join(', ')}`);
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ConfigError(`${path} must be nonblank text`);
  }
  return value;
}

function integer(value: unknown, path: string, minimum = 0): number {
  if (!Number.isSafeInteger(value) || (value as number) < minimum) {
    throw new ConfigError(`${path} must be an integer >= ${minimum}`);
  }
  return value as number;
}

function reportHour(value: unknown, path: string): number {
  const hour = integer(value, path);
  if (hour > 23) throw new ConfigError(`${path} must be an hour from 0 to 23`);
  return hour;
}

function parseReports(value: unknown, state: ParseState): W1ReportsConfig {
  const raw = value === undefined ? {} : object(value, 'reports');
  collectIgnoredKeys(
    raw,
    ['full_report_hours', 'reminder_start_hour', 'reminder_end_hour', 'daily_hour'],
    'reports',
    state
  );
  const hours = raw.full_report_hours === undefined ? [8, 13, 18] : raw.full_report_hours;
  if (!Array.isArray(hours)) throw new ConfigError('reports.full_report_hours must be an array');
  const reports = {
    full_report_hours: hours.map((hour, index) =>
      reportHour(hour, `reports.full_report_hours[${index}]`)
    ),
    reminder_start_hour: reportHour(
      raw.reminder_start_hour === undefined ? 9 : raw.reminder_start_hour,
      'reports.reminder_start_hour'
    ),
    reminder_end_hour: reportHour(
      raw.reminder_end_hour === undefined ? 21 : raw.reminder_end_hour,
      'reports.reminder_end_hour'
    ),
    daily_hour: reportHour(
      raw.daily_hour === undefined ? 23 : raw.daily_hour,
      'reports.daily_hour'
    ),
  };
  if (reports.reminder_start_hour > reports.reminder_end_hour) {
    throw new ConfigError('reports.reminder_start_hour must be <= reports.reminder_end_hour');
  }
  return reports;
}

function stringList(value: unknown, path: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new ConfigError(`${path} must be an array of strings`);
  return value.map((item, index) => text(item, `${path}[${index}]`));
}

function optionalText(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : text(value, path);
}

function wikiPath(value: string, home: string): string {
  const expanded =
    value === '~'
      ? home
      : value.startsWith('~/')
        ? join(home, value.slice(2))
        : value.replace(/^\$\{HOME\}(?=\/|$)/, home);
  return isAbsolute(expanded) ? expanded : value;
}

function configPath(value: string, home: string): string {
  const expanded =
    value === '~'
      ? home
      : value.startsWith('~/')
        ? join(home, value.slice(2))
        : value.replace(/^\$\{HOME\}(?=\/|$)/, home);
  return isAbsolute(expanded) ? expanded : resolve(home, expanded);
}

function parseEffort(value: unknown, path: string): RuntimeEffort {
  if (typeof value !== 'string' || !['low', 'medium', 'high', 'max', 'xhigh'].includes(value))
    throw new ConfigError(path + ' is not a supported effort level');
  return value as RuntimeEffort;
}

function parseMemberModels(value: unknown): Record<string, MemberModel> {
  const entries = object(value, 'agent.member_models');
  const profiles: Record<string, MemberModel> = Object.create(null);
  for (const [id, entry] of Object.entries(entries)) {
    if (
      !id.trim() ||
      id !== id.trim() ||
      ['owner', 'constructor', '__proto__', 'prototype'].includes(id)
    )
      throw new ConfigError('agent.member_models requires a member principal id');
    const raw = object(entry, 'agent.member_models entry');
    if (Object.keys(raw).some((key) => !['backend', 'model', 'effort'].includes(key)))
      throw new ConfigError('agent.member_models accepts only backend, model and effort');
    const backend = raw.backend;
    if (backend !== 'claude' && backend !== 'codex')
      throw new ConfigError('agent.member_models backend must be claude or codex');
    const model = text(raw.model, 'agent.member_models model').trim();
    if (model.startsWith('-') || /\s/.test(model))
      throw new ConfigError('agent.member_models requires a model identifier');
    profiles[id] = {
      backend,
      model,
      ...(raw.effort === undefined
        ? {}
        : { effort: parseEffort(raw.effort, 'agent.member_models effort') }),
    };
  }
  return profiles;
}

function parseAgent(value: unknown, home: string, state: ParseState): W1AgentConfig {
  const raw = object(value, 'agent');
  collectIgnoredKeys(raw, AGENT_KEYS, 'agent', state);
  const backend = text(raw.backend, 'agent.backend');
  if (backend !== 'claude' && backend !== 'codex') {
    throw new ConfigError('agent.backend must be claude or codex');
  }
  const effort = parseEffort(raw.effort ?? 'medium', 'agent.effort');
  const sandbox = raw.codex_sandbox;
  if (
    sandbox !== undefined &&
    !['read-only', 'workspace-write', 'danger-full-access'].includes(String(sandbox))
  ) {
    throw new ConfigError('agent.codex_sandbox is not a supported sandbox');
  }
  let tools: W1AgentConfig['tools'];
  if (raw.tools !== undefined) {
    const toolConfig = object(raw.tools, 'agent.tools');
    collectIgnoredKeys(toolConfig, ['mcp_config'], 'agent.tools', state);
    tools = {
      ...(toolConfig.mcp_config === undefined
        ? {}
        : { mcp_config: configPath(text(toolConfig.mcp_config, 'agent.tools.mcp_config'), home) }),
    };
  }
  const codexHome = optionalText(raw.codex_home, 'agent.codex_home');
  const codexCwd = optionalText(raw.codex_cwd, 'agent.codex_cwd');
  let fetchHosts: string[] | undefined;
  if (raw.autonomous_web_fetch !== undefined) {
    if (!Array.isArray(raw.autonomous_web_fetch))
      throw new ConfigError('agent.autonomous_web_fetch must be a list of hosts');
    fetchHosts = raw.autonomous_web_fetch.map((host, index) => {
      const value = typeof host === 'string' ? host.trim().toLowerCase() : '';
      if (value !== '*' && !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(value))
        throw new ConfigError(
          `agent.autonomous_web_fetch[${index}] must be a host such as example.com, or *`
        );
      return value;
    });
  }
  return {
    backend: backend as RuntimeBackend,
    model: text(raw.model, 'agent.model'),
    effort,
    ...(raw.member_models === undefined
      ? {}
      : { member_models: parseMemberModels(raw.member_models) }),
    max_turns: integer(raw.max_turns, 'agent.max_turns', 1),
    timeout: integer(raw.timeout, 'agent.timeout', 1),
    // A turn that keeps working runs on; this caps its cost while run_token_budget is off
    // (owner, 2026-10-03: the longest owner turn so far took 645 s).
    max_turn_ms: integer(raw.max_turn_ms ?? 3_600_000, 'agent.max_turn_ms', 1),
    run_token_budget: integer(raw.run_token_budget ?? 0, 'agent.run_token_budget'),
    codex_thread_token_cap: integer(
      raw.codex_thread_token_cap ?? 150_000,
      'agent.codex_thread_token_cap'
    ),
    ...(codexHome === undefined ? {} : { codex_home: configPath(codexHome, home) }),
    ...(codexCwd === undefined ? {} : { codex_cwd: configPath(codexCwd, home) }),
    ...(sandbox === undefined ? {} : { codex_sandbox: sandbox as RuntimeSandbox }),
    ...(tools === undefined ? {} : { tools }),
    ...(fetchHosts === undefined ? {} : { autonomous_web_fetch: fetchHosts }),
  };
}

function parseMessenger(
  value: unknown,
  name: 'discord' | 'slack',
  state: ParseState
): W1MessengerConfig {
  const raw = value === undefined ? {} : object(value, name);
  collectIgnoredKeys(
    raw,
    ['enabled', 'owner_channel_id', 'allowed_channels', 'owner_user_ids', 'file_delivery'],
    name,
    state
  );
  if (typeof (raw.enabled ?? false) !== 'boolean')
    throw new ConfigError(`${name}.enabled must be boolean`);
  const enabled = (raw.enabled ?? false) as boolean;
  const allowedChannels = stringList(raw.allowed_channels, `${name}.allowed_channels`);
  const ownerChannelId = optionalText(raw.owner_channel_id, `${name}.owner_channel_id`);
  const ownerUserIds = stringList(raw.owner_user_ids, `${name}.owner_user_ids`);
  if (enabled && ownerChannelId === undefined)
    throw new ConfigError(`${name}.owner_channel_id is required when ${name}.enabled is true`);
  if (enabled && allowedChannels.length === 0)
    throw new ConfigError(`${name}.allowed_channels is required when ${name}.enabled is true`);
  if (ownerChannelId !== undefined && !allowedChannels.includes(ownerChannelId)) {
    throw new ConfigError(`${name}.owner_channel_id must be listed in ${name}.allowed_channels`);
  }
  if (enabled && ownerUserIds.length === 0)
    throw new ConfigError(`${name}.owner_user_ids is required when ${name}.enabled is true`);
  return {
    enabled,
    ...(ownerChannelId === undefined ? {} : { owner_channel_id: ownerChannelId }),
    allowed_channels: allowedChannels,
    owner_user_ids: Array.from(new Set(ownerUserIds.map((id) => id.trim()))),
    file_delivery: fileDelivery(raw, name),
  };
}

function fileDelivery(raw: Record<string, unknown>, name: MessengerName): boolean {
  const value = raw.file_delivery ?? true;
  if (typeof value !== 'boolean') throw new ConfigError(`${name}.file_delivery must be boolean`);
  return value;
}

/** Messengers the owner agent may send files through: enabled, with file delivery on. */
export function fileDeliveryMessengers(
  config: Pick<W1Config, 'telegram' | 'discord' | 'slack'>
): MessengerName[] {
  return (['telegram', 'discord', 'slack'] as const).filter((name) => {
    const messenger = config[name];
    return messenger !== undefined && messenger.enabled && messenger.file_delivery;
  });
}

function parseDelivery(value: unknown, state: ParseState): W1DeliveryConfig {
  const raw = value === undefined ? {} : object(value, 'delivery');
  collectIgnoredKeys(
    raw,
    ['reports', 'notifications', 'security_alerts', 'interrupted_notice', 'progress_text', 'drive'],
    'delivery',
    state
  );
  const route = (key: 'reports' | 'notifications' | 'security_alerts'): MessengerName => {
    const selected = raw[key] ?? 'telegram';
    if (selected !== 'telegram' && selected !== 'discord' && selected !== 'slack') {
      throw new ConfigError(`delivery.${key} must be telegram, discord, or slack`);
    }
    return selected;
  };
  const notice = raw.interrupted_notice;
  if (notice !== undefined && (typeof notice !== 'string' || notice.trim() === '')) {
    throw new ConfigError('delivery.interrupted_notice must be nonblank text');
  }
  const progress =
    raw.progress_text === undefined ? undefined : parseProgressText(raw.progress_text);
  return {
    reports: route('reports'),
    notifications: route('notifications'),
    security_alerts: route('security_alerts'),
    ...(notice === undefined ? {} : { interrupted_notice: notice }),
    ...(progress === undefined ? {} : { progress_text: progress }),
    ...(raw.drive === undefined ? {} : { drive: parseDriveDelivery(raw.drive, state) }),
  };
}

export type ProgressTextKey = (typeof PROGRESS_TEXT_KEYS)[number];
const PROGRESS_TEXT_KEYS = [
  'working',
  'toolCalls',
  'errors',
  'more',
  'preparing',
  'error',
  'unconfirmed',
  'stopped',
  'interrupted',
  'tool',
  'code',
  'file',
] as const;

function parseProgressText(value: unknown): NonNullable<W1DeliveryConfig['progress_text']> {
  const raw = object(value, 'delivery.progress_text');
  const text = (path: string, item: unknown): string => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new ConfigError(`${path} must be nonblank text`);
    }
    return item;
  };
  const result: NonNullable<W1DeliveryConfig['progress_text']> = {};
  for (const [key, item] of Object.entries(raw)) {
    if (key === 'tools') {
      const tools = object(item, 'delivery.progress_text.tools');
      result.tools = Object.fromEntries(
        Object.entries(tools).map(([name, label]) => [
          name,
          text(`delivery.progress_text.tools.${name}`, label),
        ])
      );
    } else if ((PROGRESS_TEXT_KEYS as readonly string[]).includes(key)) {
      result[key as ProgressTextKey] = text(`delivery.progress_text.${key}`, item);
    } else {
      throw new ConfigError(
        `delivery.progress_text.${key} is not a progress text key (${PROGRESS_TEXT_KEYS.join(', ')}, tools)`
      );
    }
  }
  return result;
}

const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;
const DOMAIN =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseDriveDelivery(value: unknown, state: ParseState): W1DriveDeliveryConfig {
  const raw = object(value, 'delivery.drive');
  collectIgnoredKeys(raw, ['folder', 'readers'], 'delivery.drive', state);
  const folder = text(raw.folder, 'delivery.drive.folder');
  if (!DRIVE_ID.test(folder))
    throw new ConfigError('delivery.drive.folder must be a Drive folder id');
  if (!Array.isArray(raw.readers) || raw.readers.length === 0) {
    throw new ConfigError('delivery.drive.readers must list at least one reader');
  }
  const readers = raw.readers.map((entry, index): DriveReader => {
    const field = `delivery.drive.readers[${index}]`;
    const reader = object(entry, field);
    const keys = Object.keys(reader);
    if (keys.length !== 1 || !['domain', 'group', 'user'].includes(keys[0]!)) {
      throw new ConfigError(`${field} must have exactly one of domain, group or user`);
    }
    const kind = keys[0] as 'domain' | 'group' | 'user';
    const target = text(reader[kind], `${field}.${kind}`);
    if (kind === 'domain' ? !DOMAIN.test(target) : !EMAIL.test(target)) {
      throw new ConfigError(
        `${field}.${kind} must be ${kind === 'domain' ? 'a domain name' : 'an email address'}`
      );
    }
    return { [kind]: target } as DriveReader;
  });
  return { folder, readers };
}

function parseConfigValue(
  value: unknown,
  options: ParseConfigOptions = {}
): { config: W1Config; ignored: readonly string[] } {
  const home = options.home ?? homedir();
  const state: ParseState = { ignored: [] };
  const raw = object(value, 'config');
  collectIgnoredKeys(raw, CONFIG_KEYS, '', state);
  if (raw.version !== 1) throw new ConfigError('version must be 1');
  const timezone = text(
    raw.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    'timezone'
  );
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new ConfigError(`timezone "${timezone}" is not a valid IANA time zone`);
  }
  const database = object(raw.database, 'database');
  collectIgnoredKeys(database, ['path'], 'database', state);
  const logging = object(raw.logging, 'logging');
  collectIgnoredKeys(logging, ['level', 'file'], 'logging', state);
  const level = text(logging.level, 'logging.level');
  if (!['debug', 'info', 'warn', 'error'].includes(level)) {
    throw new ConfigError('logging.level is not supported');
  }
  const telegramRaw = raw.telegram === undefined ? {} : object(raw.telegram, 'telegram');
  if (Object.hasOwn(telegramRaw, 'token')) {
    throw new ConfigError('run mama secret set MAMA_TELEGRAM_TOKEN and remove telegram.token');
  }
  if (Object.hasOwn(telegramRaw, 'owner_user_ids')) {
    throw new ConfigError(
      'telegram.owner_user_ids is no longer supported; run mama register-owner <telegram id>'
    );
  }
  collectIgnoredKeys(
    telegramRaw,
    ['enabled', 'owner_chat_id', 'allowed_chats', 'polling', 'file_delivery'],
    'telegram',
    state
  );
  if (typeof (telegramRaw.enabled ?? false) !== 'boolean') {
    throw new ConfigError('telegram.enabled must be boolean');
  }
  const telegramEnabled = (telegramRaw.enabled ?? false) as boolean;
  if (telegramRaw.polling !== undefined && typeof telegramRaw.polling !== 'boolean') {
    throw new ConfigError('telegram.polling must be boolean');
  }
  const allowedChats = stringList(telegramRaw.allowed_chats, 'telegram.allowed_chats');
  const ownerChatId = optionalText(telegramRaw.owner_chat_id, 'telegram.owner_chat_id');
  if (telegramEnabled && ownerChatId === undefined) {
    throw new ConfigError('telegram.owner_chat_id is required when telegram.enabled is true');
  }
  if (ownerChatId !== undefined && !/^-[1-9]\d*$/.test(ownerChatId)) {
    throw new ConfigError(
      'telegram.owner_chat_id must be a group or supergroup id (negative); private chats go to personal intake and cannot reach the common session'
    );
  }
  if (ownerChatId !== undefined && !allowedChats.includes(ownerChatId)) {
    throw new ConfigError('telegram.owner_chat_id must be listed in telegram.allowed_chats');
  }
  const jevRaw = raw.jev === undefined ? {} : object(raw.jev, 'jev');
  collectIgnoredKeys(jevRaw, ['enabled', 'keyFile', 'vocabFile'], 'jev', state);
  if (typeof (jevRaw.enabled ?? false) !== 'boolean') {
    throw new ConfigError('jev.enabled must be boolean');
  }
  const jev: W1JevConfig = {
    enabled: (jevRaw.enabled ?? false) as boolean,
    keyFile: configPath(
      text(jevRaw.keyFile ?? join(home, '.mama', 'jev-key'), 'jev.keyFile'),
      home
    ),
    vocabFile: configPath(
      text(jevRaw.vocabFile ?? join(home, '.mama', 'backfill', 'vocab.json'), 'jev.vocabFile'),
      home
    ),
  };
  const wikiRaw = raw.wiki === undefined ? undefined : object(raw.wiki, 'wiki');
  if (wikiRaw !== undefined)
    collectIgnoredKeys(wikiRaw, ['enabled', 'vaultPath', 'wikiDir'], 'wiki', state);
  let wiki: W1WikiConfig | undefined;
  if (wikiRaw !== undefined) {
    if (typeof (wikiRaw.enabled ?? false) !== 'boolean') {
      throw new ConfigError('wiki.enabled must be boolean');
    }
    const enabled = (wikiRaw.enabled ?? false) as boolean;
    const vaultPath = optionalText(wikiRaw.vaultPath, 'wiki.vaultPath');
    const rawWikiDir = optionalText(wikiRaw.wikiDir, 'wiki.wikiDir');
    if (enabled && (vaultPath === undefined || rawWikiDir === undefined)) {
      throw new ConfigError('enabled wiki requires wiki.vaultPath and wiki.wikiDir');
    }
    wiki = {
      enabled,
      ...(vaultPath === undefined ? {} : { vaultPath: configPath(vaultPath, home) }),
      ...(rawWikiDir === undefined ? {} : { wikiDir: wikiPath(rawWikiDir, home) }),
    };
  }
  return {
    config: {
      version: 1,
      timezone,
      ...(raw.tools_root === undefined
        ? {}
        : {
            tools_root: validateToolsRoot(text(raw.tools_root, 'tools_root'), [
              home,
              join(home, '.mama'),
              ...(raw.member_root === undefined ? [] : [text(raw.member_root, 'member_root')]),
            ]),
          }),
      ...(raw.member_root === undefined
        ? {}
        : {
            member_root: validateMemberRoot(text(raw.member_root, 'member_root'), [
              home,
              join(home, '.mama'),
            ]),
          }),
      agent: parseAgent(raw.agent, home, state),
      database: { path: configPath(text(database.path, 'database.path'), home) },
      logging: {
        level: level as W1Config['logging']['level'],
        file: configPath(text(logging.file, 'logging.file'), home),
      },
      telegram: {
        enabled: telegramEnabled,
        ...(ownerChatId === undefined ? {} : { owner_chat_id: ownerChatId }),
        allowed_chats: allowedChats,
        // Absent means the daemon polls, as in the archive gateway (`polling !== false`);
        // only an explicit `false` hands inbound polling to another instance.
        polling: (telegramRaw.polling ?? true) as boolean,
        file_delivery: fileDelivery(telegramRaw, 'telegram'),
      },
      discord: parseMessenger(raw.discord, 'discord', state),
      slack: parseMessenger(raw.slack, 'slack', state),
      delivery: parseDelivery(raw.delivery, state),
      jev,
      reports: parseReports(raw.reports, state),
      ...(wiki === undefined ? {} : { wiki }),
    },
    ignored: Object.freeze(state.ignored),
  };
}

export function parseConfig(value: unknown, options: ParseConfigOptions = {}): W1Config {
  return parseConfigValue(value, options).config;
}

export function defaultConfigPath(home = homedir()): string {
  return join(home, '.mama', 'config.yaml');
}

export function loadConfig(options: LoadConfigOptions = {}): W1Config {
  const path = options.path ?? options.configPath ?? defaultConfigPath(options.home);
  let parsed: unknown;
  try {
    parsed = yaml.load(readFileSync(path, 'utf8'));
  } catch {
    // YAML parser messages contain source snippets, which can include obsolete inline secrets.
    throw new ConfigError(`Cannot load config ${path}: check file access and YAML syntax`);
  }
  const loaded = parseConfigValue(parsed, { home: options.home });
  (options.onIgnored ?? warnIgnored)(loaded.ignored);
  return loaded.config;
}
