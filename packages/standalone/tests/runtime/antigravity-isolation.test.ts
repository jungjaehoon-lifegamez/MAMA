import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  antigravityActionPermission,
  prepareAntigravityIsolation,
} from '../../src/runtime/antigravity-isolation.js';

describe('managed Antigravity isolation', () => {
  let root: string;
  let workspace: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'agy-isolation-'));
    workspace = join(root, 'workspace');
    mkdirSync(join(workspace, '.git'), { recursive: true });
    writeFileSync(join(workspace, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  function prepare(webSearch: boolean) {
    return prepareAntigravityIsolation({
      runtimeRoot: root,
      workspaceDir: workspace,
      deniedReadPaths: [join(root, 'private')],
      webSearch,
      env: { PATH: '/bin', HOME: '/unmanaged', GEMINI_API_KEY: 'fixture', NODE_OPTIONS: 'fixture' },
    });
  }
  it('keeps the managed account and protected path out of native reads, and limits MCP and shell grants', () => {
    const { home, processEnv, settingsPath } = prepare(false);
    expect(processEnv.HOME).toBe(home);
    expect(processEnv.PATH).toBe('/bin');
    expect(processEnv.GEMINI_API_KEY).toBeUndefined();
    expect(processEnv.NODE_OPTIONS).toBeUndefined();
    const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
    expect(settings).toMatchObject({
      enableTerminalSandbox: true,
      toolPermission: 'proceed-in-sandbox',
      agentMode: 'accept-edits',
      allowNonWorkspaceAccess: false,
    });
    expect(settings.permissions.allow).toEqual([
      'read_file(*)',
      expect.stringMatching(/^write_file\(.*\/workspace\)$/),
      'mcp(mama/*)',
    ]);
    expect(settings.permissions.deny).toEqual(
      expect.arrayContaining([
        `read_file(${home})`,
        `read_file(${join(root, 'private')})`,
        'unsandboxed(*)',
        'read_url(*)',
        'execute_url(*)',
      ])
    );
  });
  it('replaces search grants on role changes', () => {
    const { home, policyFingerprint } = prepare(true);
    const profile = join(home, '.gemini/config/agents/mama.md');
    expect(readFileSync(profile, 'utf8')).toContain('  - search_web\n');
    expect(prepare(false).policyFingerprint).not.toBe(policyFingerprint);
    expect(readFileSync(profile, 'utf8')).not.toContain('search_web');
    expect(readFileSync(profile, 'utf8')).not.toContain('  - run_command\n');
  });
  it('preserves and reports a workspace customization that could replace the managed agent', () => {
    const directory = join(workspace, '_agent');
    mkdirSync(directory);
    writeFileSync(join(directory, 'agents.json'), '[]\n');
    expect(() => prepare(true)).toThrow('unmanaged customizations');
    expect(readFileSync(join(directory, 'agents.json'), 'utf8')).toBe('[]\n');
  });
});

it('approves only the action MCP tool by its native name for one request', () => {
  const options = [
    { kind: 'allow_once', optionId: 'single' },
    { kind: 'allow_always', optionId: 'persistent' },
  ];
  expect(antigravityActionPermission({ options, toolCall: { name: 'mcp_mama_code_act' } })).toBe(
    'single'
  );
  expect(
    antigravityActionPermission({
      options,
      toolCall: { name: 'run_command', title: 'Run mcp_mama_code_act' },
    })
  ).toBeUndefined();
  expect(
    antigravityActionPermission({ options: [options[1]], toolCall: { name: 'mcp_mama_code_act' } })
  ).toBeUndefined();
});
