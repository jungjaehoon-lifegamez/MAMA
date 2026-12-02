import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { normalizeReadPaths, physicalReadPath } from './backend-security.js';

interface AntigravityIsolationOptions {
  runtimeRoot: string;
  workspaceDir: string;
  deniedReadPaths: readonly string[];
  /** The common session and owner-role DMs have native search. */
  webSearch: boolean;
  env?: NodeJS.ProcessEnv;
}

const customizationDirs = ['.agents', '.agent', '_agents', '_agent'];

function writeControlFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temp, content, { mode: 0o600, flag: 'wx' });
  renameSync(temp, path);
}

function fileRule(action: 'read_file' | 'write_file', path: string): string {
  // The CLI parses action(target). Globs, parentheses and line breaks cannot name a literal path.
  if (/[*()\r\n]/u.test(path))
    throw new Error('Path cannot be expressed as an Antigravity permission');
  return `${action}(${path})`;
}

/** Install the principal's ACP settings outside the agent-writable workspace, before spawning agy. */
export function prepareAntigravityIsolation(options: AntigravityIsolationOptions) {
  const workspace = physicalReadPath(options.workspaceDir);
  const home = physicalReadPath(join(options.runtimeRoot, 'runtime', 'antigravity-home'));
  if (workspace === home || home.startsWith(workspace + sep) || workspace.startsWith(home + sep)) {
    throw new Error('Antigravity requires separate workspace and runtime home directories');
  }
  // Antigravity discovers named agents and hooks in these folders, even when a managed agent was
  // requested explicitly. Preserve any pre-existing owner material and report the conflicting path.
  const customizations = customizationDirs.map((name) => join(workspace, name));
  for (const path of customizations) {
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (entry && (!entry.isDirectory() || readdirSync(path).length)) {
      throw new Error(`Antigravity workspace contains unmanaged customizations at ${path}`);
    }
  }
  const git = join(workspace, '.git');
  if (
    !lstatSync(git, { throwIfNoEntry: false })?.isDirectory() ||
    !lstatSync(join(git, 'HEAD'), { throwIfNoEntry: false })?.isFile()
  ) {
    throw new Error('Antigravity requires the MAMA workspace git boundary');
  }

  const denyRead = [
    ...new Set([
      ...options.deniedReadPaths.map((path) => resolve(path)),
      ...normalizeReadPaths(options.deniedReadPaths),
      home,
    ]),
  ];
  const settings = {
    agentMode: 'accept-edits',
    toolPermission: 'proceed-in-sandbox',
    enableTerminalSandbox: true,
    allowNonWorkspaceAccess: false,
    disableSlashCommands: true,
    permissions: {
      allow: ['read_file(*)', fileRule('write_file', workspace), 'mcp(mama/*)'],
      deny: [
        ...denyRead.map((path) => fileRule('read_file', path)),
        ...[git, join(workspace, '.claude'), ...customizations].map((path) =>
          fileRule('write_file', path)
        ),
        'unsandboxed(*)',
        // read_url grants also allow domains in the shell sandbox. Keep direct fetch/browser off.
        'read_url(*)',
        'execute_url(*)',
      ],
    },
  };
  const toolNames = [
    'view_file',
    'list_dir',
    'find_by_name',
    'grep_search',
    'write_to_file',
    'replace_file_content',
    'multi_replace_file_content',
    // agy 1.5.20/21's macOS shell profile did not enforce the configured product read denies.
    // Grant shell only through a host-enforced boundary.
    ...(options.webSearch ? ['search_web'] : []),
  ];
  const agent = [
    '---',
    'name: mama',
    'description: MAMA workspace agent',
    'mainAgent: true',
    'subagent: false',
    'inheritCustomizations: false',
    'inheritMcp: true',
    'commandExecutionPolicy: sandbox',
    'tools:',
    ...toolNames.map((name) => `  - ${name}`),
    '---',
    'Use the host instructions for the current session.',
    '',
  ].join('\n');

  const settingsPath = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  writeControlFile(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  writeControlFile(join(home, '.gemini', 'config', 'agents', 'mama.md'), agent);
  // Provider-internal transfers must not follow a workspace-owned temporary path.
  const tmp = join(home, 'tmp');
  mkdirSync(tmp, { recursive: true, mode: 0o700 });
  const source = options.env ?? process.env;
  const processEnv: NodeJS.ProcessEnv = {
    HOME: home,
    TMPDIR: tmp,
    XDG_CONFIG_HOME: join(home, '.config'),
    XDG_DATA_HOME: join(home, '.local', 'share'),
    XDG_CACHE_HOME: join(home, '.cache'),
    XDG_STATE_HOME: join(home, '.local', 'state'),
    AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
  };
  for (const name of ['PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ']) {
    if (source[name] !== undefined) processEnv[name] = source[name];
  }
  const policyFingerprint = createHash('sha256')
    .update(JSON.stringify([settings, agent]))
    .digest('hex');
  return { home, processEnv, agent: 'mama', settingsPath, policyFingerprint };
}

/** Named ACP agents inherit MCP from their managed home. Session-provided servers are only
 * visible on the default agent in agy 1.5.21. Register exactly the host action server. */
export function writeAntigravityActionServer(
  home: string,
  command: string,
  env: Record<string, string>
): string {
  const config =
    JSON.stringify({
      mcpServers: {
        mama: {
          command: process.execPath,
          args: [command, '--antigravity'],
          env,
          enabledTools: ['code_act'],
          tools: { code_act: { eager: true } },
        },
      },
    }) + '\n';
  writeControlFile(join(home, '.gemini', 'config', 'mcp_config.json'), config);
  return config;
}

/** agy 1.5.21 requests this once per MCP execution in accept-edits mode. The action
 * server authenticates each call against the live principal and its native session. */
export function antigravityActionPermission(params: Record<string, unknown>): string | undefined {
  const call = params.toolCall as { name?: unknown } | undefined;
  if (call?.name !== 'mcp_mama_code_act' || !Array.isArray(params.options)) return undefined;
  const allow = params.options.find((option) => option?.kind === 'allow_once');
  return typeof allow?.optionId === 'string' ? allow.optionId : undefined;
}
