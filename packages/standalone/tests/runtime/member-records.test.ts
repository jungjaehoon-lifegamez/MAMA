import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
import {
  createPrincipalRepository,
  exportPrincipalRecords,
  erasePrincipalRecords,
  type ActionResult,
  type ErasureStoreCount,
} from '@jungjaehoon/mama-core';
import { fixture, roots } from '../helpers/member-runtime.js';
import { createApprovalStore } from '../../src/runtime/approval-store.js';
import {
  createPersonalSourceStore,
  personalConnectorName,
} from '../../src/runtime/personal-source-store.js';
import { memberPaths, memberClaudeTmpDir } from '../../src/runtime/member-paths.js';
import { memberFileInventory } from '../../src/api/member-export.js';
import { resolvePrincipalAccess } from '../../src/runtime/principal-access.js';
import { OWNER_FILE_MAX_UPLOAD_BYTES, validateWorkspaceFile } from '../../src/api/file-delivery.js';
import Database from '../../src/storage-sqlite.js';
import { RawStore } from '../../src/storage/source-archive.js';
import { outboundLedgerKey } from '../../src/gateways/telegram-message-ledger.js';

interface FixtureData {
  id: string;
  recordId?: string;
  confirmationToken: string;
  status: string;
  counts: Record<string, unknown>;
  fileCount: number;
  fileBytes: number;
  eraseFileCount: number;
  eraseFileBytes: number;
  commandId: string;
}
const data = (r: ActionResult): FixtureData => {
  expect(r.status, JSON.stringify(r)).toBe('completed');
  return (r as { data: FixtureData }).data;
};
async function setup(toolsRoot?: string) {
  const uploads: Array<{ bytes: Buffer; principal: string; operationId: string; path?: string }> =
    [];
  const receipts: Array<{ text: string; principal: string; operationId: string }> = [];
  const telegram = {
    sendFile: vi.fn(async (path, _caption, operationId, member) => {
      const file = validateWorkspaceFile(member.filesRoot, path, OWNER_FILE_MAX_UPLOAD_BYTES, true);
      uploads.push({
        bytes: fs.readFileSync(file.path),
        principal: member.access.principalId,
        operationId,
        path,
      });
      f.ledger.claim(`file:${operationId}`, {
        deliveryTarget: `telegram:${f.memberDm}`,
        payloadIdentity: createHash('sha256').update(fs.readFileSync(file.path)).digest('hex'),
      });
      f.ledger.markDelivered(`file:${operationId}`);
      return { sentAs: 'document' as const, size: file.size, messageId: 'fixture-accepted' };
    }),
    sendMemberText: vi.fn(async (access, text, operationId) => {
      receipts.push({ text, principal: access.principalId, operationId });
      return true;
    }),
    memberTextDelivered: (access, operationId) =>
      receipts.some(
        (receipt) => receipt.principal === access.principalId && receipt.operationId === operationId
      ),
    retireMemberJobText: () => {},
  };
  const f = await fixture(
    'codex',
    true,
    false,
    'UTC',
    telegram,
    `fixture-member-${randomUUID()}`,
    undefined,
    undefined,
    [],
    toolsRoot
  );
  const paths = memberPaths(f.root, f.member);
  const put = (path: string, text = 'fixture bytes') => {
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.writeFileSync(path, text);
  };
  put(join(paths.workspaceDir, 'files', 'personal.txt'));
  put(join(paths.codexHome, 'auth.json'), 'fixture credential');
  put(join(paths.workspaceDir, 'files', 'temp', 'report.xlsx'), 'fixture report');
  put(join(paths.workspaceDir, 'files', 'config.yaml'), 'fixture config');
  put(join(paths.workspaceDir, 'files', 'runtime', 'session-credential'), 'fixture member file');
  put(join(paths.workspaceDir, 'files', 'member-export-00000000-0000-0000-0000-000000000002.zip'));
  const temp = memberClaudeTmpDir(f.member);
  roots.push(temp);
  put(join(temp, 'transcript.jsonl'));
  put(join(paths.workspaceDir, '.tmp', 'omitted.txt'));
  const suffix = '00000000-0000-0000-0000-000000000001';
  const archive = join(f.root, `.retired-${f.member}-${suffix}`);
  put(join(archive, 'runtime', 'workspace', 'archived.txt'));
  put(join(archive, 'runtime', '.codex', 'auth.json'), 'fixture credential');
  put(join(archive, 'runtime', 'runtime', 'session-credential'), 'fixture credential');
  put(
    join(archive, 'runtime', 'workspace', 'files', 'temp', 'report.xlsx'),
    'fixture retired report'
  );
  put(join(archive, 'runtime', 'workspace', 'files', 'config.yaml'), 'fixture retired config');
  put(join(archive, 'runtime', 'workspace', '.tmp', 'omitted.txt'));
  const tempArchive = join(dirname(temp), `.retired-${temp.split('/').at(-1)}-${suffix}`);
  roots.push(tempArchive);
  put(join(tempArchive, 'archived-temp.txt'));
  const neighbor = join(f.root, `.retired-${f.member}-extra-${suffix}`);
  put(join(neighbor, 'keep.txt'));
  put(join(f.home, 'workspace', 'owner.txt'), 'owner bytes');
  f.ledger.claim('owner-entry', {
    deliveryTarget: 'telegram:fixture-owner',
    payloadIdentity: 'a'.repeat(64),
  });
  f.ledger.markDelivered('owner-entry');
  f.ledger.claim('member-entry', {
    deliveryTarget: `telegram:${f.memberDm}`,
    payloadIdentity: 'a'.repeat(64),
  });
  f.ledger.markDelivered('member-entry');
  f.ledger.claim(`telegram:${f.memberDm}:123`);
  await f.settled(f.message('owner', 'owner chat'));
  const preview = async () => data((await f.act('records.erase')).result);
  let latestCommand: string | undefined;
  const confirm = async (token: string) => {
    const result = data((await f.act('records.erase', { confirmationToken: token })).result);
    latestCommand = result.commandId;
    return result;
  };
  const finish = async () => {
    await vi.waitFor(() =>
      expect(
        receipts.some((r) => !latestCommand || r.operationId === `${latestCommand}:receipt`)
      ).toBe(true)
    );
    await f.runtime.surface.memberRecords.idle();
    const { text, operationId } = latestCommand
      ? receipts.find((r) => r.operationId === `${latestCommand}:receipt`)!
      : receipts.at(-1)!;
    expect(text).not.toMatch(/^\s*\{/);
    expect(text).toContain('Your enrollment and grants are kept.');
    const commandId = operationId.replace(/:receipt$/, '');
    const row = f.runtime.database.adapter
      .prepare('SELECT counts_json FROM principal_erasure_receipts WHERE command_id=?')
      .get(commandId) as { counts_json: string } | undefined;
    const core: Record<string, ErasureStoreCount> = Object.fromEntries(
      Object.keys(row ? JSON.parse(row.counts_json) : {}).map((name) => [
        name,
        { deleted: 0, tombstoned: 0, wiped: 0, in_flight: 0 },
      ])
    );
    const product: Record<string, number> = {};
    for (const line of text.split('\n')) {
      const count = /^([a-z_]+): (.+)\.$/.exec(line);
      if (!count) continue;
      for (const [, n, action] of count[2].matchAll(
        /(\d+) (deleted|tombstoned|wiped|in flight)/g
      )) {
        if (core[count[1]])
          core[count[1]][action.replace(' ', '_') as keyof ErasureStoreCount] = Number(n);
        else product[count[1]] = Number(n);
      }
    }
    const file = /^Files: (\d+) files, (\d+) bytes\.$/m.exec(text);
    expect(file).not.toBeNull();
    product.files = Number(file![1]);
    product.fileBytes = Number(file![2]);
    const failed = /^Erasure stopped at (.+?): (.+)\.$/m.exec(text);
    const failedStep =
      failed?.[1] === 'native session retirement' ? 'retire' : failed?.[1].replaceAll(' ', '_');
    if (failed) {
      if (
        ['retire', 'export', 'export_delivery', 'file_check'].includes(failedStep!) &&
        !text.includes('delivery is uncertain')
      )
        expect(text).toContain('Nothing was erased.');
      else if (!text.includes('delivery is uncertain')) {
        expect(text).toContain('Earlier steps are done.');
        expect(text).toContain('Make a new erasure request');
      }
    } else expect(text).toMatch(/^Your personal records and files were erased\./);
    return {
      text,
      commandId,
      status: failed ? 'failed' : 'erased',
      failedStep,
      error: failed?.[2],
      core,
      product,
    };
  };
  const dispatch = (
    principalId: string,
    ref: string,
    action = 'records.erase',
    input: unknown = {},
    extra = {}
  ) =>
    f.runtime.surface.dispatch(
      { action, input },
      {
        access:
          principalId === 'owner'
            ? f.runtime.surface.ownerAccess
            : resolvePrincipalAccess(principalId, {
                adapter: f.runtime.database.adapter,
                ownerAccess: f.runtime.surface.ownerAccess,
                actionsFor: f.runtime.surface.catalog.actionsFor,
                agentId: 'fixture-agent',
              }),
        session: { sourceMessageRef: ref, ...extra },
      }
    );
  return {
    ...f,
    get runtime() {
      return f.runtime;
    },
    get ledger() {
      return f.ledger;
    },
    telegram,
    uploads,
    receipts,
    paths,
    put,
    temp,
    archive,
    tempArchive,
    neighbor,
    preview,
    confirm,
    finish,
    dispatch,
  };
}

it('exports core and product rows and regular files, excluding credentials and prior zips', async () => {
  const f = await setup();
  const request = await runExport(f);
  expect(data(request.result).status).toBe('scheduled');
  expect(f.uploads).toHaveLength(1);
  expect(f.uploads[0].principal).toBe(f.member);
  const zip = unzipSync(f.uploads[0].bytes);
  const core = JSON.parse(strFromU8(zip['core.json']));
  const product = JSON.parse(strFromU8(zip['product.json']));
  expect(core.counts).toEqual(
    Object.fromEntries(
      Object.entries(core.stores).map(([name, rows]) => [name, (rows as unknown[]).length])
    )
  );
  expect(product.counts).toEqual(
    Object.fromEntries(
      Object.entries(product.stores).map(([name, rows]) => [name, (rows as unknown[]).length])
    )
  );
  expect(core.counts.decisions).toBe(
    exportPrincipalRecords(f.runtime.database.adapter, f.member).counts.decisions
  );
  const keys = Object.keys(zip).join('\n');
  expect(keys).toContain('personal.txt');
  expect(zip[`files/${f.member}/workspace/files/temp/report.xlsx`]).toBeDefined();
  expect(zip[`files/${f.member}/workspace/files/config.yaml`]).toBeDefined();
  expect(zip[`files/${f.member}/workspace/files/runtime/session-credential`]).toBeDefined();
  expect(zip[`files/${f.member}/runtime/session-credential`]).toBeUndefined();
  expect(
    zip[`files/${f.archive.split('/').at(-1)}/runtime/workspace/files/temp/report.xlsx`]
  ).toBeDefined();
  expect(
    zip[`files/${f.archive.split('/').at(-1)}/runtime/workspace/files/config.yaml`]
  ).toBeDefined();
  expect(
    zip[`files/${f.archive.split('/').at(-1)}/runtime/runtime/session-credential`]
  ).toBeUndefined();
  expect(fs.existsSync(f.uploads[0].path!)).toBe(false);
  expect(keys).toContain('archived.txt');
  expect(keys).toContain('transcript.jsonl');
  expect(keys).toContain('archived-temp.txt');
  expect(keys).not.toMatch(/\.codex\/auth.json|member-export-00000000|keep.txt|omitted.txt/);
  expect(strFromU8(zip['product.json'])).not.toContain('owner chat');
  expect(Object.values(zip).some((bytes) => strFromU8(bytes).includes('fixture credential'))).toBe(
    false
  );
});

it('P9 exports and erases personal workflow and file skills while keeping common skills', async () => {
  const tools = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'fixture-p9-skill-tools-')));
  roots.push(tools);
  fs.writeFileSync(join(tools, '.mama-document-toolkit'), 'mama-document-toolkit-v1\n');
  const f = await setup(tools);
  const skill = {
    topic: 'fixture-personal-skill',
    kind: 'workflow',
    summary: 'Personal fixture procedure',
    details: 'PERSONAL_SKILL_CONTENT',
    appliesWhen: 'When making a fixture',
    steps: ['Write the fixture'],
    evidenceChecks: ['Read it back'],
    source: { package: 'fixture', source_type: 'fixture' },
  };
  const saved = data((await f.act('memory.save', skill)).result).id;
  const commonTurn = f.message('owner', 'Save common fixture skill', f.managingOwner, {
    action: 'memory.save',
    input: { ...skill, topic: 'fixture-common-skill', details: 'COMMON_SKILL_CONTENT' },
  });
  await f.settled(commonTurn);
  const common = data(f.resultFor(commonTurn)!).id;
  const commonFile = join(f.home, 'workspace', 'skills', 'fixture-common-skill', 'SKILL.md');
  f.put(
    commonFile,
    '---\nname: fixture-common-skill\ndescription: Common procedure\n---\nCOMMON_FILE_SKILL'
  );
  const publish = f.message('owner', 'Publish common file skill', f.managingOwner, {
    action: 'skill.publish',
    input: { name: 'fixture-common-skill' },
  });
  await f.settled(publish);
  expect(f.resultFor(publish)).toMatchObject({ status: 'completed' });
  const personalFile = join(f.paths.workspaceDir, 'skills', 'fixture-skill', 'SKILL.md');
  f.put(
    personalFile,
    '---\nname: fixture-skill\ndescription: Fixture procedure\n---\nPERSONAL_FILE_SKILL'
  );
  f.put(
    join(f.paths.workspaceDir, 'skills', 'fixture-skill', 'scripts', 'run.sh'),
    'printf fixture > artifact.txt\n'
  );
  await runExport(f);
  const archive = unzipSync(f.uploads.at(-1)!.bytes);
  const exported = JSON.parse(strFromU8(archive['core.json']));
  expect(
    exported.stores.decisions.some(
      (record: { id: string; kind: string }) => record.id === saved && record.kind === 'workflow'
    )
  ).toBe(true);
  expect(JSON.stringify(exported.stores.decisions)).not.toContain('COMMON_SKILL_CONTENT');
  expect(Object.keys(archive).join('\n')).not.toContain('fixture-common-skill');
  expect(strFromU8(archive[`files/${f.member}/workspace/skills/fixture-skill/SKILL.md`])).toContain(
    'PERSONAL_FILE_SKILL'
  );
  expect(archive[`files/${f.member}/workspace/skills/fixture-skill/scripts/run.sh`]).toBeDefined();
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  expect(fs.existsSync(personalFile)).toBe(false);
  expect(exportPrincipalRecords(f.runtime.database.adapter, f.member).stores.decisions).toEqual([]);
  const read = await f.runtime.surface.hostToolCall(
    'skill.read',
    { id: common },
    'fixture-common-read'
  );
  expect(read).toMatchObject({
    status: 'completed',
    data: { kind: 'workflow', details: 'COMMON_SKILL_CONTENT' },
  });
  expect(
    fs.readFileSync(join(tools, 'skills', 'fixture-common-skill', 'SKILL.md'), 'utf8')
  ).toContain('COMMON_FILE_SKILL');
});

it('exports an owner-role member own records and files without the common records it may read', async () => {
  const f = await setup();
  const repo = createPrincipalRepository(f.runtime.database.adapter);
  repo.grantRole({ principalId: f.member, role: 'owner', now: 5 });
  const input = {
    topic: 'fixture-owner-role',
    kind: 'fact',
    summary: 'PERSONAL_OWNER_ROLE_RECORD',
    details: 'Fixture personal details',
    source: { package: 'fixture', source_type: 'fixture' },
  };
  await f.act('memory.save', input);
  data(
    await f.runtime.surface.hostToolCall(
      'memory.save',
      {
        ...input,
        summary: 'COMMON_OWNER_ROLE_RECORD',
      },
      'fixture-common-record'
    )
  );
  await runExport(f);
  const zip = unzipSync(f.uploads[0].bytes);
  expect(f.uploads[0].principal).toBe(f.member);
  // Personal tool traces retain authorised common reads; the exported records stay personal.
  const exported = JSON.parse(strFromU8(zip['core.json']));
  expect(JSON.stringify(exported.stores.decisions)).toContain('PERSONAL_OWNER_ROLE_RECORD');
  expect(JSON.stringify(exported.stores.decisions)).not.toContain('COMMON_OWNER_ROLE_RECORD');
  expect(strFromU8(zip['product.json'])).not.toContain('owner chat');
  expect(Object.keys(zip).join('\n')).toContain('personal.txt');
  expect(Object.keys(zip).join('\n')).not.toContain('owner.txt');
  expect(repo.listRoles(f.member)).toHaveLength(1);
});

it.each(['owner', 'delta', 'scheduled', 'replay', 'subagent', 'unknown-ref'])(
  'denies %s and lists actions only for the member',
  async (origin) => {
    const f = await setup();
    await runExport(f); // positive control fails before P9
    const own = f.message(f.member);
    await f.settled(own, f.member);
    const mailbox = f.runtime.runtime.mailbox!;
    const ref =
      origin === 'subagent'
        ? 'subagent:fixture'
        : origin === 'unknown-ref'
          ? 'missing'
          : origin === 'delta' || origin === 'scheduled'
            ? 'fixture-other'
            : own;
    if (ref === 'fixture-other')
      mailbox.enqueue({
        id: ref,
        principalId: f.member,
        kind: origin === 'delta' ? 'source_delta' : 'scheduled',
        channelKey: 'fixture',
        occurredAt: Date.now(),
      });
    for (const action of ['records.export', 'records.erase']) {
      expect(
        await f.dispatch(
          origin === 'owner' ? 'owner' : f.member,
          ref,
          action,
          {},
          origin === 'replay' ? { replaySourceEndMs: 1 } : {}
        )
      ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
    }
    const memberHelp = JSON.stringify(data(await f.dispatch(f.member, own, 'help')));
    const ownerHelp = JSON.stringify(data(await f.dispatch('owner', own, 'help')));
    expect(memberHelp).toContain('records.export');
    expect(memberHelp).toContain('records.erase');
    expect(ownerHelp).not.toContain('records.export');
    expect(ownerHelp).not.toContain('records.erase');
  }
);

it('binds and replaces tokens and refuses issuing, pre-issued, foreign and used confirmations', async () => {
  const f = await setup();
  const early = f.message(f.member);
  await f.settled(early, f.member);
  const issued = await f.act('records.erase');
  const first = data(issued.result);
  const second = await f.preview();
  for (const [ref, token] of [
    [issued.ref, first.confirmationToken],
    [early, second.confirmationToken],
  ])
    expect(
      await f.dispatch(f.member, ref, 'records.erase', { confirmationToken: token })
    ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
  const same = await f.act('records.erase');
  const token = data(same.result).confirmationToken;
  expect(
    await f.dispatch(f.member, same.ref, 'records.erase', { confirmationToken: token })
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
  const other = createPrincipalRepository(f.runtime.database.adapter).registerMember({
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-other',
    now: 4,
  });
  await f.runtime.serveMember(other);
  const otherRef = f.message(other);
  await f.settled(otherRef, other);
  expect(
    await f.dispatch(other, otherRef, 'records.erase', { confirmationToken: token })
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
  expect(await f.confirm(token)).toMatchObject({ status: 'scheduled' });
  await f.finish();
  const later = f.message(f.member);
  await f.settled(later, f.member);
  expect(
    await f.dispatch(f.member, later, 'records.erase', { confirmationToken: token })
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
});

it('keeps common management receipts visible to another owner after the acting owner personal erasure', async () => {
  const f = await setup();
  const db = f.runtime.database.adapter;
  const repo = createPrincipalRepository(db);
  repo.grantRole({ principalId: f.member, role: 'owner', now: 4 });
  const target = repo.registerMember({
    connector: 'telegram',
    namespace: 'private',
    externalId: 'fixture-managed-member',
    now: 5,
  });
  await f.runtime.serveMember(target);
  for (const change of ['grant', 'revoke', 'suspend', 'resume', 'offboard']) {
    data(
      (
        await f.actAs(f.member, `manage.member.${change}`, {
          principalId: target,
          ...(['grant', 'revoke'].includes(change)
            ? { scopeKind: 'project', scopeId: 'fixture-audit-partition' }
            : {}),
        })
      ).result
    );
  }
  const pickRef = `telegram:${f.memberDm}:selection`;
  f.runtime.recordHostExchange({
    message: {
      id: pickRef,
      channelKey: f.memberDm,
      senderPrincipalId: f.member,
      occurredAt: Date.now(),
      text: 'Member selection for enrollment',
      payload: { enrollmentSelection: true },
    },
    reply: {
      text: 'Enrollment refused: fixture own identity',
      occurredAt: Date.now(),
      deliveryVerified: true,
    },
  });
  const receipts = () =>
    db
      .prepare(
        "SELECT source_id, author, content FROM connector_event_index WHERE memory_scope_id='owner' AND channel='host:management' ORDER BY source_id"
      )
      .all();
  const before = receipts();
  expect(before).toHaveLength(12);
  const actions = db
    .prepare(
      "SELECT json_extract(metadata_json, '$.input.managementAction') AS action FROM connector_event_index WHERE memory_scope_id='owner' AND author=? AND json_extract(metadata_json, '$.input.managementAction') IS NOT NULL ORDER BY source_timestamp_ms, rowid"
    )
    .all(f.member);
  expect(actions).toEqual(
    ['grant', 'revoke', 'suspend', 'resume', 'offboard'].map((change) => ({
      action: `manage.member.${change}`,
    }))
  );
  const listed = (await f.actAs(f.managingOwner, 'manage.member.list')).result;
  expect(listed).toMatchObject({
    data: {
      recentEnrollments: [
        { at: expect.any(String), receipt: 'Enrollment refused: fixture own identity' },
      ],
    },
  });
  const preview = await f.preview();
  expect(await f.confirm(preview.confirmationToken)).toMatchObject({ status: 'scheduled' });
  expect((await f.finish()).status).toBe('erased');
  expect(
    db.prepare('SELECT 1 FROM connector_event_index WHERE source_id=?').get(pickRef)
  ).toBeUndefined();
  expect(receipts()).toEqual(before);
  const after = (await f.actAs(f.managingOwner, 'manage.member.list')).result;
  expect(after).toMatchObject({
    data: {
      recentEnrollments: (listed as { data: { recentEnrollments: unknown } }).data
        .recentEnrollments,
    },
  });
});

it('erases after settlement, preserves owner and shared rows, receipts counts and starts a fresh session', async () => {
  const f = await setup();
  const codeAct = f.runtime.surface.catalog.entry('code_act');
  const carriedContext = {
    access: { ...f.runtime.surface.ownerAccess, principalId: f.member },
    operationId: 'fixture-carried',
    session: { modelRunId: 'fixture-carried-run' },
  };
  await codeAct.exec({ code: 'globalThis.saved = "personal value";' }, carriedContext);
  expect(await codeAct.exec({ code: 'return saved;' }, carriedContext)).toMatchObject({
    value: 'personal value',
  });
  const db = f.runtime.database.adapter;
  const saved = data(
    (
      await f.act('memory.save', {
        topic: 'fixture',
        kind: 'decision',
        summary: 'fixture personal',
        details: 'fixture evidence',
        source: { package: 'fixture', source_type: 'fixture' },
      })
    ).result
  );
  const cited = data(
    (
      await f.act('memory.save', {
        topic: 'fixture-cited',
        kind: 'decision',
        summary: 'fixture cited content',
        details: 'fixture evidence',
        source: { package: 'fixture', source_type: 'fixture' },
      })
    ).result
  );
  const ownerSave = data(
    await f.runtime.surface.hostToolCall(
      'memory.save',
      {
        topic: 'fixture-owner',
        kind: 'decision',
        summary: 'owner summary',
        details: 'fixture evidence',
        source: { package: 'fixture', source_type: 'fixture' },
      },
      'fixture-owner-save'
    )
  );
  db.prepare('UPDATE decisions SET source_refs_json=? WHERE id=?').run(
    JSON.stringify([`memory:${cited.id}`]),
    ownerSave.id
  );
  const shared = data(
    await f.runtime.surface.hostToolCall(
      'work.create',
      { topic: 'fixture-work', summary: 'fixture work', set: { title: 'fixture work' } },
      'fixture-work'
    )
  );
  // Shared revisions attributed to the member remain byte-for-byte unchanged.
  db.prepare('UPDATE command_bindings SET principal_id=? WHERE command_id=?').run(
    f.member,
    'fixture-work'
  );
  const sharedBefore = db.prepare('SELECT * FROM commitment_assignments').all();
  const ownerBefore = db
    .prepare(
      "SELECT * FROM connector_event_index WHERE memory_scope_kind='user' AND memory_scope_id='owner'"
    )
    .all();
  const workTotal = db.prepare('SELECT count(*) AS n FROM commitments').get();
  const ledgerOwner = f.ledger.get('owner-entry');
  const rawStore = new RawStore(join(f.home, 'raw'));
  try {
    for (const principal of [f.member, 'owner'])
      rawStore.save(
        'chat',
        [
          {
            source: 'chat',
            sourceId: `fixture-pending-${principal}`,
            channel: 'fixture',
            author: principal,
            content: 'fixture pending payload',
            timestamp: new Date(),
            type: 'message',
            memoryScopeKind: 'user',
            memoryScopeId: principal,
          },
        ],
        { collectOnly: true }
      );
    // A personal source the member and another person both collect (personal-connectors.md, C5).
    for (const principal of [f.member, 'other-person'])
      rawStore.save(personalConnectorName(principal, 'chatwork'), [
        {
          source: personalConnectorName(principal, 'chatwork'),
          sourceId: `fixture-personal-${principal}`,
          channel: 'fixture-key:111',
          author: 'someone',
          content: 'fixture personal source',
          timestamp: new Date(),
          type: 'message',
          memoryScopeKind: 'user',
          memoryScopeId: principal,
        },
      ]);
    createPersonalSourceStore(db).bind(f.member, 'chatwork', [{ id: '111', name: 'room' }]);
  } finally {
    rawStore.close();
  }
  const rawBefore = new Database(join(f.home, 'raw', 'chat', 'raw.db'));
  const ownerRaw = rawBefore.prepare("SELECT * FROM raw_items WHERE memory_scope_id='owner'").all();
  const memberRaw = rawBefore
    .prepare('SELECT source_id FROM raw_items WHERE memory_scope_id=?')
    .all(f.member) as Array<{ source_id: string }>;
  const ownerPending = rawBefore
    .prepare(
      "SELECT * FROM pending_core_projections WHERE json_extract(payload_json,'$.memoryScopeId')='owner'"
    )
    .all();
  rawBefore.close();
  // A proposal from the member's DM is theirs; the common session's is not (approvals.md, P1).
  const proposals = createApprovalStore(f.runtime.database.adapter);
  for (const [principalId, requestKey] of [
    [f.member, 'member-draft'],
    [null, 'common-draft'],
  ] as const)
    proposals.propose({
      action: 'chatwork.message.send',
      input: { roomId: '1', body: `fixture ${requestKey}` },
      principalId,
      modelRunId: null,
      requestKey,
    });
  const p = await f.preview();
  const oldSession = f.turns.at(-1)!.session;
  const oldPoolSession = f.pool.getSessionInfo(`member:${f.member}:runtime`)!.sessionId;
  expect(p.fileCount).toBeGreaterThan(0);
  expect(p.fileBytes).toBeGreaterThan(0);
  const expectedFiles = { count: 0, bytes: 0 };
  const countFiles = (path: string) => {
    const stat = fs.lstatSync(path);
    if (stat.isDirectory()) for (const entry of fs.readdirSync(path)) countFiles(join(path, entry));
    else if (stat.isFile() && path !== f.paths.credentialPath) {
      expectedFiles.count++;
      expectedFiles.bytes += stat.size;
    }
  };
  for (const tree of [f.paths.runtimeRoot, f.archive, f.temp, f.tempArchive]) countFiles(tree);
  expect(await f.confirm(p.confirmationToken)).toMatchObject({ status: 'scheduled' });
  const receipt = await f.finish();
  expect(receipt.status).toBe('erased');
  expect(await codeAct.exec({ code: 'return typeof saved;' }, carriedContext)).toMatchObject({
    value: 'undefined',
  });
  const coreReceipt = erasePrincipalRecords(db, {
    principalId: f.member,
    commandId: receipt.commandId,
  });
  expect(receipt.core).toEqual(coreReceipt.counts);
  expect(receipt.product.files).toBe(expectedFiles.count);
  expect(receipt.product.fileBytes).toBe(expectedFiles.bytes);
  expect(receipt.text).not.toContain('principal_erasure_receipts: 0');
  expect(Object.values(coreReceipt.counts).every((count) => count.in_flight === 0)).toBe(true);
  const erasedCited = db
    .prepare('SELECT erased_at, summary FROM decisions WHERE id=?')
    .get(cited.id) as { erased_at: number; summary: string | null };
  expect(erasedCited.erased_at).toBeGreaterThan(0);
  expect(erasedCited.summary).toBeNull();
  expect(receipt.product.connector_event_index).toBeGreaterThan(0);
  const exportedProduct = JSON.parse(strFromU8(unzipSync(f.uploads[0].bytes)['product.json']));
  expect(receipt.product.raw_items).toBe(exportedProduct.counts.raw_items);
  expect(receipt.product.connector_event_index).toBe(exportedProduct.counts.connector_event_index);
  expect(receipt.product.pending_core_projections).toBe(1);
  expect(receipt.product.message_ledger).toBe(2);
  expect(receipt.product.approval_proposals).toBe(1);
  expect(exportedProduct.counts.approval_proposals).toBe(1);
  expect(db.prepare('SELECT principal_id, request_key FROM approval_proposals').all()).toEqual([
    { principal_id: null, request_key: 'common-draft' },
  ]);
  expect(exportedProduct.counts.personal_chatwork_raw_items).toBe(1);
  expect(receipt.product.personal_chatwork_raw_items).toBe(1);
  const personalAfter = new RawStore(join(f.home, 'raw'));
  try {
    expect(personalAfter.count(personalConnectorName(f.member, 'chatwork'))).toBe(0);
    expect(personalAfter.count(personalConnectorName('other-person', 'chatwork'))).toBe(1);
  } finally {
    personalAfter.close();
  }
  expect(createPersonalSourceStore(db).list(f.member)).toEqual([]);
  expect(f.ledger.get('member-entry')).toBeNull();
  expect(f.ledger.get(`telegram:${f.memberDm}:123`)).toBeNull();
  expect(f.ledger.get('owner-entry')).toEqual(ledgerOwner);
  expect(db.prepare('SELECT count(*) AS n FROM commitments').get()).toEqual(workTotal);
  expect(db.prepare('SELECT * FROM commitment_assignments').all()).toEqual(sharedBefore);
  expect(
    db
      .prepare(
        "SELECT * FROM connector_event_index WHERE memory_scope_kind='user' AND memory_scope_id='owner'"
      )
      .all()
  ).toEqual(ownerBefore);
  expect(
    db.prepare('SELECT id FROM decisions WHERE id=?').get(saved.id ?? saved.recordId)
  ).toBeUndefined();
  expect(
    db.prepare('SELECT id FROM decisions WHERE id=?').get(ownerSave.id ?? ownerSave.recordId)
  ).toBeDefined();
  expect(shared).toBeDefined();
  for (const path of [f.archive, f.tempArchive, f.temp]) expect(fs.existsSync(path)).toBe(false);
  expect(fs.readFileSync(join(f.home, 'workspace', 'owner.txt'), 'utf8')).toBe('owner bytes');
  expect(fs.existsSync(f.neighbor)).toBe(true);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(false);
  expect([...f.pool.listSessions().values()].some((s) => s.sessionId === oldPoolSession)).toBe(
    false
  );
  const chatReceipt = db
    .prepare(
      "SELECT * FROM connector_event_index WHERE memory_scope_id=? AND json_extract(metadata_json,'$.deliveryVerified')=1"
    )
    .all(f.member) as Array<{ content: string }>;
  expect(chatReceipt.some((r) => r.content === f.receipts.at(-1)!.text)).toBe(true);
  const raw = new Database(join(f.home, 'raw', 'chat', 'raw.db'));
  try {
    expect(
      raw
        .prepare(
          "SELECT count(*) AS n FROM raw_items WHERE memory_scope_id=? AND content='fixture personal'"
        )
        .get(f.member)
    ).toEqual({ n: 0 });
    for (const row of memberRaw)
      expect(
        raw.prepare('SELECT * FROM raw_items WHERE source_id=?').get(row.source_id)
      ).toBeUndefined();
    expect(raw.prepare("SELECT * FROM raw_items WHERE memory_scope_id='owner'").all()).toEqual(
      ownerRaw
    );
    expect(
      raw
        .prepare(
          "SELECT * FROM pending_core_projections WHERE json_extract(payload_json,'$.memoryScopeId')='owner'"
        )
        .all()
    ).toEqual(ownerPending);
    expect(
      raw
        .prepare(
          "SELECT * FROM pending_core_projections WHERE json_extract(payload_json,'$.memoryScopeId')=?"
        )
        .all(f.member)
    ).toEqual([]);
  } finally {
    raw.close();
  }
  await f.settled(f.message(f.member), f.member);
  expect(f.turns.at(-1)!.fresh).toBe(true);
  expect(f.turns.at(-1)!.session).not.toBe(oldSession);
  expect(
    fs
      .readdirSync(f.paths.workspaceDir)
      .filter((name) => name !== '.git' && name !== '.claude' && name !== '.tmp')
  ).toEqual([]);
  expect(fs.readdirSync(join(f.paths.workspaceDir, '.tmp'))).toEqual([]);
  const binding = db
    .prepare(
      'SELECT command_id FROM judgment_commands WHERE record_id IS NULL AND erased_at IS NOT NULL LIMIT 1'
    )
    .get() as { command_id: string };
  expect(binding).toBeDefined();
  const result = await f.runtime.surface.dispatch(
    {
      action: 'memory.save',
      input: {
        topic: 'fixture',
        kind: 'decision',
        summary: 'fixture personal',
        details: 'fixture evidence',
        source: { package: 'fixture', source_type: 'fixture' },
      },
      operationId: binding.command_id,
    },
    {
      access: resolvePrincipalAccess(f.member, {
        adapter: db,
        ownerAccess: f.runtime.surface.ownerAccess,
        actionsFor: f.runtime.surface.catalog.actionsFor,
        agentId: 'fixture-agent',
      }),
    }
  );
  expect(result).toMatchObject({
    status: 'failed',
    error: { message: expect.stringContaining('erased') },
  });
  expect(
    db.prepare('SELECT id FROM decisions WHERE id=?').get(saved.id ?? saved.recordId)
  ).toBeUndefined();
});

it.each(['failed', 'oversize'])(
  'a %s export erases nothing and serves the member again',
  async (kind) => {
    const f = await setup();
    if (kind === 'failed') f.telegram.sendFile.mockRejectedValue(new Error('fixture rejected'));
    else
      fs.writeFileSync(
        join(f.paths.workspaceDir, 'files', 'huge.bin'),
        randomBytes(OWNER_FILE_MAX_UPLOAD_BYTES + 1)
      );
    const p = await f.preview();
    const core = exportPrincipalRecords(f.runtime.database.adapter, f.member);
    expect(await f.confirm(p.confirmationToken)).toMatchObject({ status: 'scheduled' });
    const receipt = await f.finish();
    expect(receipt.status).toBe('failed');
    expect(receipt.failedStep).toBe(kind === 'oversize' ? 'export' : 'export_delivery');
    if (kind === 'oversize') {
      expect(receipt.error).toMatch(/\d+ bytes/);
      expect(f.telegram.sendFile).not.toHaveBeenCalled();
    }
    expect(
      fs
        .readdirSync(join(f.paths.workspaceDir, 'files'))
        .filter(
          (name) =>
            name.startsWith('member-export-') &&
            name !== 'member-export-00000000-0000-0000-0000-000000000002.zip'
        )
    ).toEqual([]);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
    expect(fs.readFileSync(join(f.paths.workspaceDir, 'files', 'personal.txt'), 'utf8')).toBe(
      'fixture bytes'
    );
    expect(f.ledger.get('member-entry')).not.toBeNull();
    expect(exportPrincipalRecords(f.runtime.database.adapter, f.member).counts.decisions).toBe(
      core.counts.decisions
    );
    expect(
      f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
    ).toEqual([]);
  }
);

it.each(['created', 'rewritten', 'omitted_rewritten'] as const)(
  'keeps every store and queued message when a file is %s during export delivery',
  async (change) => {
    const f = await setup();
    const db = f.runtime.database.adapter;
    await f.act('memory.save', {
      topic: 'fixture',
      kind: 'decision',
      summary: 'fixture personal',
      details: 'fixture evidence',
      source: { package: 'fixture', source_type: 'fixture' },
    });
    const rawStore = new RawStore(join(f.home, 'raw'));
    try {
      rawStore.save(
        'chat',
        [
          {
            source: 'chat',
            sourceId: 'fixture-pending',
            channel: 'fixture',
            author: f.member,
            content: 'fixture pending payload',
            timestamp: new Date(),
            type: 'message',
            memoryScopeKind: 'user',
            memoryScopeId: f.member,
          },
        ],
        { collectOnly: true }
      );
      const file = join(f.paths.workspaceDir, 'files', 'personal.txt');
      if (change === 'omitted_rewritten')
        fs.linkSync(file, join(f.home, 'workspace', 'outside-link.txt'));
      const preview = await f.preview();
      const send = f.telegram.sendFile.getMockImplementation()!;
      let uploading = false;
      let accept!: () => void;
      const wait = new Promise<void>((r) => {
        accept = r;
      });
      let core!: ReturnType<typeof exportPrincipalRecords>;
      let index!: unknown[];
      let raw!: ReturnType<RawStore['exportScope']>;
      const ledger = f.ledger.listForTelegramDm(f.memberDm);
      const session = f.pool.getSessionInfo(`member:${f.member}:runtime`)!.sessionId;
      let complete!: () => void;
      f.holdMemberCompletion(
        new Promise<void>((r) => {
          complete = r;
        })
      );
      f.telegram.sendFile.mockImplementationOnce(async (...args) => {
        const sent = await send(...args);
        core = exportPrincipalRecords(db, f.member);
        index = db
          .prepare(
            "SELECT * FROM connector_event_index WHERE source_connector='chat' AND memory_scope_id=?"
          )
          .all(f.member);
        raw = rawStore.exportScope('chat', 'user', f.member);
        uploading = true;
        await wait;
        if (change === 'created') f.put(join(f.paths.workspaceDir, 'files', 'new.txt'));
        else {
          const before = fs.statSync(file);
          f.put(file, 'changed bytes'); // Same inode and size; mtime must still be compared.
          fs.utimesSync(file, before.atime, new Date(before.mtimeMs + 2000));
          expect(fs.statSync(file).size).toBe(before.size);
          expect(fs.statSync(file).ino).toBe(before.ino);
        }
        return sent;
      });
      // A personal source survives an erasure that stops at the file check (#590 review).
      createPersonalSourceStore(db).bind(f.member, 'chatwork', [{ id: '111', name: 'room' }]);
      const personalName = personalConnectorName(f.member, 'chatwork');
      rawStore.save(personalName, [
        {
          source: personalName,
          sourceId: 'fixture-personal-kept',
          channel: 'fixture-key:111',
          author: 'someone',
          content: 'fixture personal source',
          timestamp: new Date(),
          type: 'message',
          memoryScopeKind: 'user',
          memoryScopeId: f.member,
        },
      ]);
      try {
        await f.confirm(preview.confirmationToken);
        const queued = f.message(f.member);
        const turns = f.turns.length;
        complete();
        f.holdMemberCompletion(undefined);
        await vi.waitFor(() => expect(uploading).toBe(true));
        expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)!.status).toBe('pending');
        accept();
        const receipt = await f.finish();
        expect(receipt).toMatchObject({ status: 'failed', failedStep: 'file_check' });
        expect(receipt.text).toContain('Your files changed while the export was being sent.');
        expect(receipt.text).toContain('Nothing was erased.');
        expect(receipt.text).toContain('Ask again');
        expect(createPersonalSourceStore(db).list(f.member)).toHaveLength(1);
        expect(rawStore.count(personalName)).toBe(1);
        expect(receipt.text).toContain('0 messages');
        const remaining = exportPrincipalRecords(db, f.member);
        for (const [store, rows] of Object.entries(core.stores))
          for (const row of rows)
            expect(remaining.stores[store], store).toContainEqual(
              store === 'mailbox_inputs' && row.status === 'pending'
                ? expect.objectContaining({
                    id: row.id,
                    principal_id: row.principal_id,
                    stimulus_id: row.stimulus_id,
                    payload_json: row.payload_json,
                  })
                : row
            );
        const indexAfter = db
          .prepare(
            "SELECT * FROM connector_event_index WHERE source_connector='chat' AND memory_scope_id=?"
          )
          .all(f.member);
        for (const row of index) expect(indexAfter).toContainEqual(row);
        const rawAfter = rawStore.exportScope('chat', 'user', f.member);
        for (const store of ['raw_items', 'pending_core_projections'] as const)
          for (const row of raw[store]) expect(rawAfter[store]).toContainEqual(row);
        expect(
          f.ledger
            .listForTelegramDm(f.memberDm)
            .filter((entry) => entry.key !== `file:${receipt.commandId}:export`)
        ).toEqual(ledger);
        expect(db.prepare('SELECT * FROM principal_erasure_receipts').all()).toEqual([]);
        expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
        expect([...f.pool.listSessions().values()].some((s) => s.sessionId === session)).toBe(
          false
        );
        expect(fs.existsSync(f.archive)).toBe(true);
        expect(fs.existsSync(f.temp)).toBe(true);
        expect(fs.existsSync(f.tempArchive)).toBe(true);
        expect(fs.readFileSync(file, 'utf8')).toBe(
          change === 'created' ? 'fixture bytes' : 'changed bytes'
        );
        if (change === 'created')
          expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'new.txt'))).toBe(true);
        expect(fs.existsSync(f.uploads[0].path!)).toBe(false);
        await f.settled(queued, f.member);
        expect(f.turns).toHaveLength(turns + 1);
        expect(
          db
            .prepare('SELECT content FROM connector_event_index WHERE source_id=?')
            .get(`host:${receipt.commandId}:reply`)
        ).toEqual({ content: receipt.text });
      } finally {
        complete();
        f.holdMemberCompletion(undefined);
        accept();
      }
    } finally {
      rawStore.close();
    }
  }
);

it('retires before snapshot and export, includes retirement writes, and queues unserved intake', async () => {
  const f = await setup();
  const intake = f.runtime.memberIntake(f.member);
  const native = f.conversation(f.member);
  const reset = native.resetSession.bind(native);
  const stop = native.stop.bind(native);
  const order: string[] = [];
  vi.spyOn(native, 'resetSession').mockImplementation(async (...args) => {
    order.push('reset');
    await reset(...args);
  });
  vi.spyOn(native, 'stop').mockImplementationOnce(async () => {
    order.push('stop');
    await stop();
    f.put(join(f.paths.workspaceDir, 'files', 'retirement.txt'), 'fixture retirement write');
  });
  const send = f.telegram.sendFile.getMockImplementation()!;
  const refused = 'fixture-message-during-delivery';
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    order.push('export');
    expect(order).toEqual(['reset', 'stop', 'export']);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(false);
    expect(f.runtime.memberIntake(f.member)).toBeDefined();
    const receipt = intake.acceptOwnerMessage({
      id: refused,
      channelKey: 'fixture',
      occurredAt: Date.now(),
      text: 'fixture queued message',
    });
    expect(receipt.state).toBe('accepted');
    expect(f.runtime.runtime.mailbox!.readInput(refused, f.member)?.status).toBe('pending');
    const sent = await send(...args);
    const zip = unzipSync(f.uploads.at(-1)!.bytes);
    expect(strFromU8(zip[`files/${f.member}/workspace/files/retirement.txt`])).toBe(
      'fixture retirement write'
    );
    return sent;
  });
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  expect(order).toEqual(['reset', 'stop', 'export']);
});

it('keeps a room message received during the erasure with its room', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  const roomRef = 'telegram:-100:fixture-room-during-erasure';
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    // The member is retired while the export uploads; a room message waits durably.
    const intake = await f.runtime.memberIntake(f.member, '-100');
    expect(
      intake.acceptOwnerMessage({
        id: roomRef,
        channelKey: '-100',
        senderPrincipalId: f.member,
        occurredAt: Date.now(),
        text: 'fixture room message',
      }).state
    ).toBe('accepted');
    return send(...args);
  });
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  // It runs in that room session afterwards, not in the member's DM session, and is archived
  // in the room's common records, not the member's personal ones.
  expect(f.runtime.runtime.mailbox!.readInput(roomRef, f.member)?.payload).toMatchObject({
    roomChannel: '-100',
  });
  await vi.waitFor(() =>
    expect(
      f.runtime.database.adapter
        .prepare(
          "SELECT memory_scope_id FROM connector_event_index WHERE source_connector='chat' AND source_id=?"
        )
        .all(roomRef)
    ).toEqual([{ memory_scope_id: 'owner' }])
  );
});

it('keeps a room intake taken during the erasure a room intake after it ends', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  let roomIntake!: Awaited<ReturnType<typeof f.runtime.memberIntake>>;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    roomIntake = await f.runtime.memberIntake(f.member, '-100');
    return send(...args);
  });
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  // The message arrives only after the erasure ended (a queue wait or a download).
  const roomRef = 'telegram:-100:fixture-room-after-erasure';
  expect(
    roomIntake.acceptOwnerMessage({
      id: roomRef,
      channelKey: '-100',
      senderPrincipalId: f.member,
      occurredAt: Date.now(),
      text: 'fixture room message',
    }).state
  ).toBe('accepted');
  expect(f.runtime.runtime.mailbox!.readInput(roomRef, f.member)?.payload).toMatchObject({
    roomChannel: '-100',
  });
  expect(
    f.runtime.database.adapter
      .prepare(
        "SELECT memory_scope_id FROM connector_event_index WHERE source_connector='chat' AND source_id=?"
      )
      .all(roomRef)
  ).toEqual([{ memory_scope_id: 'owner' }]);
});

it('writes a personal receipt from other work after the erasure and keeps later DM ledger entries', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  const laterRef = `telegram:${f.memberDm}:fixture-later-receipt`;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    // Other principals keep running during an erasure; these land after the snapshot.
    f.runtime.recordHostExchange({
      message: {
        id: laterRef,
        channelKey: f.memberDm,
        senderPrincipalId: f.member,
        occurredAt: Date.now(),
        text: 'Fixture management notice',
      },
      reply: { text: 'Fixture later receipt', occurredAt: Date.now(), deliveryVerified: true },
    });
    f.ledger.claim('outbound:fixture-later', {
      deliveryTarget: `telegram:${f.memberDm}`,
      payloadIdentity: 'c'.repeat(64),
    });
    f.ledger.markDelivered('outbound:fixture-later');
    return send(...args);
  });
  const preview = await f.preview();
  const erasure = await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  const left = f.runtime.database.adapter
    .prepare(
      "SELECT source_id FROM connector_event_index WHERE source_connector='chat' AND memory_scope_kind='user' AND memory_scope_id=? ORDER BY rowid"
    )
    .all(f.member) as Array<{ source_id: string }>;
  // Only the receipt written for the member during the erasure is left; it was deferred until
  // the erase ended, and everything the export held is gone.
  // What is left: the erasure's own receipt and the deferred receipt, nothing exported.
  expect(left.map((row) => row.source_id).sort()).toEqual(
    [
      `host:${erasure.commandId}`,
      `host:${erasure.commandId}:reply`,
      laterRef,
      `${laterRef}:reply`,
    ].sort()
  );

  expect(f.ledger.listForTelegramDm(f.memberDm).map((entry) => entry.key)).toContain(
    'outbound:fixture-later'
  );
});

it('leaves a member under erasure unserved when an enrollment selects it during the upload', async () => {
  const f = await setup();
  const ref = f.message('owner');
  await f.settled(ref);
  const send = f.telegram.sendFile.getMockImplementation()!;
  let enrollment: unknown;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    // The upload releases the directory wait, so this completion runs now; serving the member
    // here would recreate the paths the delivered export was checked against.
    enrollment = await f.runtime.completeMemberEnrollment({
      sourceMessageRef: ref,
      ownerUserId: 'fixture-manager',
      userId: f.memberDm,
    });
    return send(...args);
  });
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  expect(enrollment).toMatchObject({
    status: 'completed',
    data: {
      status: 'exists',
      principalId: f.member,
      message: "The member's personal records are being erased; it is served again when that ends",
    },
  });
  expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
});

it('keeps a personal receipt deferred during the erasure across a restart', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  const laterRef = `telegram:${f.memberDm}:fixture-restart-receipt`;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    f.runtime.recordHostExchange({
      message: {
        id: laterRef,
        channelKey: f.memberDm,
        senderPrincipalId: f.member,
        occurredAt: Date.now(),
        text: 'Fixture management notice',
      },
      reply: { text: 'Fixture restart receipt', occurredAt: Date.now(), deliveryVerified: true },
    });
    return send(...args);
  });
  // The receipt fails before its claim, so the erasure waits for a later run with the write
  // still deferred; the restart drops everything held in memory.
  f.telegram.sendMemberText.mockRejectedValueOnce(new Error('fixture disconnected before claim'));
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts).toEqual([]);
  // No run holds the erasure now: this write goes into its durable checkpoint.
  const idleRef = `telegram:${f.memberDm}:fixture-idle-receipt`;
  f.runtime.recordHostExchange({
    message: {
      id: idleRef,
      channelKey: f.memberDm,
      senderPrincipalId: f.member,
      occurredAt: Date.now(),
      text: 'Fixture management notice',
    },
    reply: { text: 'Fixture idle receipt', occurredAt: Date.now(), deliveryVerified: true },
  });
  const personal = () =>
    (
      f.runtime.database.adapter
        .prepare(
          "SELECT source_id FROM connector_event_index WHERE source_connector='chat' AND memory_scope_kind='user' AND memory_scope_id=?"
        )
        .all(f.member) as Array<{ source_id: string }>
    ).map((row) => row.source_id);
  expect(personal()).not.toContain(idleRef);
  await f.restart();
  expect((await f.finish()).status).toBe('erased');
  expect(personal()).toEqual(
    expect.arrayContaining([laterRef, `${laterRef}:reply`, idleRef, `${idleRef}:reply`])
  );
});

it('retires P9 on its member chain while another DM keeps claiming through re-serve', async () => {
  const f = await setup();
  const preview = await f.preview();
  let finishTurn!: () => void;
  let finishUpload!: () => void;
  let uploading!: () => void;
  const turnGate = new Promise<void>((resolve) => {
    finishTurn = resolve;
  });
  const uploadGate = new Promise<void>((resolve) => {
    finishUpload = resolve;
  });
  const uploadStarted = new Promise<void>((resolve) => {
    uploading = resolve;
  });
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    uploading();
    await uploadGate;
    return send(...args);
  });
  f.blockPrincipal(f.managingOwner, turnGate);
  const running = f.message(f.managingOwner);
  try {
    await vi.waitFor(() => expect(f.turns.some((t) => t.principal === f.managingOwner)).toBe(true));
    const confirmation = await f.confirm(preview.confirmationToken);
    const inputId = Number(confirmation.commandId.split(':').at(-1));
    await vi.waitFor(() =>
      expect(
        f.runtime.database.adapter
          .prepare('SELECT status FROM mailbox_inputs WHERE id=?')
          .get(inputId)
      ).toEqual({ status: 'acked' })
    );
    await uploadStarted;
    expect(f.runtime.runtime.mailbox!.readInput(running, f.managingOwner)?.status).toBe('claimed');
    expect(f.uploads).toHaveLength(0);
    expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
    finishTurn();
    await f.settled(running, f.managingOwner);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(false);
    const before = f.turns.filter((t) => t.principal === f.managingOwner).length;
    const queued = f.message(f.managingOwner);
    await f.settled(queued, f.managingOwner);
    expect(f.turns.filter((t) => t.principal === f.managingOwner)).toHaveLength(before + 1);
    finishUpload();
    expect((await f.finish()).status).toBe('erased');
    await f.settled(queued, f.managingOwner);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
    expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(false);
    expect(f.drivers.get(f.managingOwner)?.deniedReadPaths).toContain(f.paths.runtimeRoot);
  } finally {
    finishTurn();
    finishUpload();
  }
});

it('checks the delivered inventory and deletes member trees without yielding between them', async () => {
  const f = await setup();
  const lstat = fs.lstatSync;
  const rm = fs.rmSync;
  let delivered = false;
  let removed = false;
  let observed: boolean | undefined;
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    const sent = await send(...args);
    delivered = true;
    return sent;
  });
  vi.spyOn(fs, 'lstatSync').mockImplementation(((...args) => {
    const stat = lstat(...args);
    if (delivered && observed === undefined) {
      observed = false;
      queueMicrotask(() => {
        observed = removed;
      });
    }
    return stat;
  }) as typeof fs.lstatSync);
  vi.spyOn(fs, 'rmSync').mockImplementation((path, options) => {
    rm(path, options);
    if (path === f.paths.runtimeRoot) removed = true;
  });
  syncBuiltinESMExports();
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  expect(observed).toBe(true);
});

it('previews separate export and deletion totals including managed and temporary files without private names', async () => {
  const f = await setup();
  f.put(join(f.paths.workspaceDir, '.tmp', 'preview-temp.txt'), 'fixture temporary bytes');
  f.put(join(f.paths.claudeConfigDir, '.claude.json'), 'fixture account details');
  fs.linkSync(
    join(f.paths.workspaceDir, 'files', 'personal.txt'),
    join(f.home, 'workspace', 'outside-link.txt')
  );
  const preview = await f.preview();
  const inventory = memberFileInventory(f.root, f.member);
  expect(preview).toMatchObject({
    fileCount: inventory.files.length,
    fileBytes: inventory.files.reduce((n, file) => n + file.size, 0),
    eraseFileCount: inventory.allFiles.length,
    eraseFileBytes: inventory.allFiles.reduce((n, file) => n + file.size, 0),
  });
  expect(preview.eraseFileCount).toBeGreaterThan(preview.fileCount);
  expect(preview.eraseFileBytes).toBeGreaterThan(preview.fileBytes);
  expect(inventory.allFiles.some((file) => file.path.endsWith('preview-temp.txt'))).toBe(true);
  expect(inventory.allFiles.some((file) => file.path.endsWith('.claude.json'))).toBe(true);
  expect(JSON.stringify(preview)).not.toMatch(
    /auth\.json|session-credential|\.claude\.json|preview-temp/
  );
});

it.each(['export', 'erase'] as const)(
  'labels the %s host receipt with its job kind',
  async (kind) => {
    const f = await setup();
    let commandId: string;
    if (kind === 'export') commandId = data((await runExport(f)).result).commandId;
    else {
      const preview = await f.preview();
      await f.confirm(preview.confirmationToken);
      commandId = (await f.finish()).commandId;
    }
    const db = f.runtime.database.adapter;
    expect(
      db
        .prepare('SELECT content FROM connector_event_index WHERE source_id=?')
        .get(`host:${commandId}`)
    ).toEqual({
      content: `Personal records ${kind === 'export' ? 'export' : 'erasure'} host receipt`,
    });
    expect(
      db
        .prepare('SELECT content, metadata_json FROM connector_event_index WHERE source_id=?')
        .get(`host:${commandId}:reply`)
    ).toMatchObject({
      content: f.receipts.at(-1)!.text,
      metadata_json: expect.stringContaining('"deliveryVerified":true'),
    });
  }
);

it('prevents pending and claimed waiters from starting a turn or escaping the drain after deletion', async () => {
  const f = await setup();
  const p = await f.preview();
  let release!: () => void;
  f.blockMember(
    new Promise<void>((r) => {
      release = r;
    })
  );
  const before = f.turns.filter((t) => t.principal === f.member).length + 1;
  const confirming = f.act('records.erase', { confirmationToken: p.confirmationToken });
  await vi.waitFor(() =>
    expect(f.turns.filter((t) => t.principal === f.member)).toHaveLength(before)
  );
  // Wait until confirmation's native turn starts, then queue another delivery behind it.
  const queued = f.message(f.member);
  f.runtime.runtime.mailbox!.enqueue({
    id: 'fixture-pending-after-confirm',
    kind: 'owner_message',
    principalId: f.member,
    channelKey: 'fixture',
    occurredAt: Date.now(),
    payload: { text: 'pending' },
  });
  await vi.waitFor(() =>
    expect(['pending', 'claimed']).toContain(
      f.runtime.runtime.mailbox!.readInput(queued, f.member)?.status
    )
  );
  release();
  f.blockMember(undefined);
  expect(data((await confirming).result).status).toBe('scheduled');
  await f.finish();
  await vi.waitFor(() => expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)).toBeNull());
  expect(f.turns.filter((t) => t.principal === f.member)).toHaveLength(before);
  expect(
    f.runtime.runtime.mailbox!.readInput('fixture-pending-after-confirm', f.member)
  ).toBeNull();
  await expect(f.runtime.runtime.drainOnce()).resolves.toBeDefined();
});

it('reports the failed deletion step, restores serving, and a new confirmation finishes remaining stores', async () => {
  const f = await setup();
  const p = await f.preview();
  const rm = fs.rmSync;
  const crash = vi.spyOn(fs, 'rmSync').mockImplementation((path, opts) => {
    if (path === f.paths.runtimeRoot) throw new Error('fixture file deletion failed');
    return rm(path, opts);
  });
  syncBuiltinESMExports();
  await f.confirm(p.confirmationToken);
  const failed = await f.finish();
  expect(failed).toMatchObject({ status: 'failed', failedStep: 'files' });
  expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
  crash.mockRestore();
  syncBuiltinESMExports();
  f.receipts.length = 0;
  const next = await f.preview();
  await f.confirm(next.confirmationToken);
  expect((await f.finish()).status).toBe('erased');
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(false);
});

it('rejects a symlinked export output before writing any private ZIP outside the member tree', async () => {
  const f = await setup();
  await runExport(f);
  const files = join(f.paths.workspaceDir, 'files');
  fs.rmSync(files, { recursive: true });
  const outside = join(f.home, 'workspace');
  const before = fs.readdirSync(outside);
  fs.symlinkSync(outside, files);
  expect((await runExport(f)).text).toContain('Export not sent');
  expect(fs.readdirSync(outside)).toEqual(before);
});

it.each(['resetSession', 'stop'] as const)(
  'restores actual serving and permits a later turn after native %s fails',
  async (method) => {
    const f = await setup();
    const preview = await f.preview();
    // The native method also runs when a read-deny inventory changes. Inject only after
    // retirement revokes service, so an unrelated policy refresh cannot consume this failure.
    const unserve = f.runtime.runtime.unservePrincipal.bind(f.runtime.runtime);
    let injected = false;
    vi.spyOn(f.runtime.runtime, 'unservePrincipal').mockImplementation((id) => {
      unserve(id);
      if (id === f.member && !injected) {
        injected = true;
        vi.spyOn(f.conversation(f.member), method).mockRejectedValueOnce(
          new Error('fixture retirement failed')
        );
      }
    });
    await f.confirm(preview.confirmationToken);
    expect(await f.finish()).toMatchObject({ status: 'failed', failedStep: 'retire' });
    expect(injected).toBe(true);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
    await f.settled(f.message(f.member), f.member);
    expect(f.ledger.get('member-entry')).not.toBeNull();
    expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  }
);

it('refuses a higher-id message received before the preview was issued', async () => {
  const f = await setup();
  let release!: () => void;
  f.blockMember(
    new Promise<void>((r) => {
      release = r;
    })
  );
  const before = f.turns.length;
  const issuing = f.act('records.erase');
  await vi.waitFor(() => expect(f.turns.length).toBe(before + 1));
  const early = f.message(f.member);
  await vi.waitFor(() =>
    expect(f.runtime.runtime.mailbox!.readInput(early, f.member)?.status).toBe('claimed')
  );
  release();
  f.blockMember(undefined);
  const preview = data((await issuing).result);
  const issuingRow = f.runtime.runtime.mailbox!.readInput((await issuing).ref, f.member)!;
  const earlyRow = f.runtime.runtime.mailbox!.readInput(early, f.member)!;
  expect(earlyRow.id).toBeGreaterThan(issuingRow.id);
  expect(
    await f.dispatch(f.member, early, 'records.erase', {
      confirmationToken: preview.confirmationToken,
    })
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
});

it('a new preview replaces the old token even in a valid later message', async () => {
  const f = await setup();
  const old = await f.preview();
  await f.preview();
  expect(
    (await f.act('records.erase', { confirmationToken: old.confirmationToken })).result
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
});

it('retries an unaccepted erasure receipt and records only a confirmed receipt', async () => {
  const f = await setup();
  f.telegram.sendMemberText.mockResolvedValueOnce(false);
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  expect(
    f.runtime.database.adapter
      .prepare(
        "SELECT count(*) AS n FROM connector_event_index WHERE memory_scope_id=? AND source_entity_id LIKE 'host:member-erase:%:reply'"
      )
      .get(f.member)
  ).toEqual({ n: 0 });
  f.runtime.surface.memberRecords.recover();
  await f.finish();
  expect(f.receipts).toHaveLength(1);
  expect(
    f.runtime.database.adapter
      .prepare(
        "SELECT count(*) AS n FROM connector_event_index WHERE memory_scope_id=? AND json_extract(metadata_json,'$.deliveryVerified')=1"
      )
      .get(f.member)
  ).toEqual({ n: 1 });
  expect(createPrincipalRepository(f.runtime.database.adapter).findById(f.member)?.status).toBe(
    'active'
  );
});

it('refuses inactive and unregistered principals and accepts no principal parameter', async () => {
  const f = await setup();
  await runExport(f);
  const ref = f.message(f.member);
  await f.settled(ref, f.member);
  expect((await f.dispatch(f.member, ref, 'records.export', { principalId: 'owner' })).status).toBe(
    'failed'
  );
  createPrincipalRepository(f.runtime.database.adapter).suspend(f.member, Date.now());
  for (const id of [f.member, 'unknown']) {
    for (const action of ['records.export', 'records.erase']) {
      expect(
        await f.runtime.surface.dispatch(
          { action, input: {} },
          {
            access: {
              ...resolvePrincipalAccess('owner', {
                adapter: f.runtime.database.adapter,
                ownerAccess: f.runtime.surface.ownerAccess,
                actionsFor: f.runtime.surface.catalog.actionsFor,
                agentId: 'fixture',
              }),
              principalId: id,
              actions: ['records.export', 'records.erase'],
            },
            session: { sourceMessageRef: ref },
          }
        )
      ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
    }
  }
});

it('removes an export ZIP after Telegram rejects the standalone export', async () => {
  const f = await setup();
  const before = fs.readdirSync(join(f.paths.workspaceDir, 'files'));
  f.telegram.sendFile.mockRejectedValueOnce(new Error('fixture export rejected'));
  expect((await runExport(f)).text).toContain('Export not sent');
  expect(fs.readdirSync(join(f.paths.workspaceDir, 'files'))).toEqual(before);
});

it.each(['dead', 'uncertain'] as const)(
  'clears a scheduled erasure when the confirming input ends %s and records a host receipt',
  async (outcome) => {
    const f = await setup();
    const preview = await f.preview();
    // The action has scheduled the erase; fail the runner before acceptance for dead, and fail
    // delivery after its accepted result for uncertain. All runtime/mailbox/session ports stay real.
    f.finishMemberTurn(outcome === 'dead' ? 'before_acceptance' : 'after_acceptance');
    const { ref, result } = await f.act('records.erase', {
      confirmationToken: preview.confirmationToken,
    });
    expect(data(result).status).toBe('scheduled');
    await vi.waitFor(() =>
      expect(
        outcome === 'dead'
          ? f.runtime.runtime.mailbox!.readInput(ref, f.member)?.status
          : f.runtime.runtime.mailbox!.readInput(ref, f.member)?.nativeDelivery?.state
      ).toBe(outcome)
    );
    await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
    const text = f.receipts[0].text;
    expect(text).toContain('Erasure did not run because the confirming turn did not complete');
    expect(text).toContain(outcome);
    expect(text).toContain('Your enrollment and grants are kept.');
    expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(false);
    expect(f.uploads).toEqual([]);
    expect(
      f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
    ).toEqual([]);
    await vi.waitFor(() =>
      expect(
        f.runtime.database.adapter
          .prepare(
            "SELECT content FROM connector_event_index WHERE memory_scope_id=? AND json_extract(metadata_json,'$.deliveryVerified')=1"
          )
          .all(f.member)
      ).toEqual([expect.objectContaining({ content: text })])
    );
    await f.settled(f.message(f.member), f.member);
    expect(f.turns.at(-1)!.principal).toBe(f.member);
    // A later reconcile/duplicate outcome must not resurrect the cancelled schedule or send twice.
    const row = f.runtime.runtime.mailbox!.readInput(ref, f.member)!;
    f.runtime.surface.memberRecords.onSettled(row);
    f.runtime.surface.memberRecords.onDead(row, 'fixture repeated');
    await f.runtime.surface.memberRecords.idle();
    expect(f.receipts).toHaveLength(1);
    expect(f.uploads).toEqual([]);
  }
);

it('lets owner turns run while an export uploads; only an erasure pauses claims', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  let finishUpload!: () => void;
  const uploading = new Promise<void>((resolve) => (finishUpload = resolve));
  let uploadStarted!: () => void;
  const started = new Promise<void>((resolve) => (uploadStarted = resolve));
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    uploadStarted();
    await uploading;
    return send(...args);
  });
  const request = await f.act('records.export');
  expect(data(request.result).status).toBe('scheduled');
  await started;
  expect(f.runtime.surface.memberRecords.isBusy()).toBe(false);
  expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(false);
  await f.settled(f.message('owner', 'owner turn during the upload'));
  // The member's turns run, but a second export waits for this upload.
  expect((await f.act('records.export')).result).toMatchObject({
    status: 'failed',
    error: { kind: 'denied' },
  });
  finishUpload();
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts.at(-1)!.text).toMatch(/^Export sent/);
  let busyDuringEraseUpload: boolean | undefined;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    busyDuringEraseUpload = f.runtime.surface.memberRecords.isBusy();
    return send(...args);
  });
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await vi.waitFor(() => expect(f.receipts).toHaveLength(2));
  expect(busyDuringEraseUpload).toBe(true);
  expect(f.runtime.surface.memberRecords.isBusy()).toBe(false);
});

it('holds only the confirming member pending while other people and common turns run', async () => {
  const f = await setup();
  const p = await f.preview();
  let releaseCommon!: () => void;
  let releaseConfirmation!: () => void;
  f.blockOwner(new Promise<void>((resolve) => (releaseCommon = resolve)));
  f.holdPrincipalCompletion(
    f.member,
    new Promise<void>((resolve) => (releaseConfirmation = resolve))
  );
  const common = f.message('owner');
  try {
    await vi.waitFor(() => expect(f.turns.at(-1)?.principal).toBe('owner'));
    await f.confirm(p.confirmationToken);
    expect(f.runtime.surface.memberRecords.isBusy()).toBe(true);
    expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(true);
    expect(f.runtime.surface.memberRecords.isBlocked(f.managingOwner)).toBe(false);
    expect(f.uploads).toEqual([]);
    const memberQueued = f.message(f.member);
    const otherQueued = f.message(f.managingOwner);
    releaseCommon();
    f.blockOwner(undefined);
    await f.settled(common);
    const commonQueued = f.message('owner');
    await f.runtime.runtime.drainOnce();
    expect(f.runtime.runtime.mailbox!.readInput(memberQueued, f.member)?.status).toBe('pending');
    await f.settled(otherQueued, f.managingOwner);
    await f.settled(commonQueued);
    expect(f.uploads).toEqual([]);
    releaseConfirmation();
    f.holdPrincipalCompletion(f.member, undefined);
    await f.finish();
    expect(f.runtime.surface.memberRecords.isBusy()).toBe(false);
    expect(f.runtime.runtime.mailbox!.readInput(memberQueued, f.member)).toBeNull();
    await f.settled(otherQueued, f.managingOwner);
    await f.settled(commonQueued);
  } finally {
    releaseCommon();
    releaseConfirmation();
    f.holdPrincipalCompletion(f.member, undefined);
  }
});

async function runExport(f: Awaited<ReturnType<typeof setup>>) {
  const request = await f.act('records.export');
  if (request.result.status === 'completed' && data(request.result).status === 'scheduled') {
    await f.settled(request.ref, f.member);
    await f.runtime.surface.memberRecords.idle();
  }
  const text =
    f.receipts.at(-1)?.text ??
    (request.result.status === 'failed'
      ? request.result.error.message
      : JSON.stringify(data(request.result)));
  return { ...request, text };
}

it('refuses a sparse 100 GiB export by size before reading a file', async () => {
  const f = await setup();
  const huge = join(f.paths.workspaceDir, 'files', 'huge.bin');
  f.put(huge, '');
  fs.truncateSync(huge, 100 * 1024 ** 3);
  const read = vi.spyOn(fs, 'readSync').mockImplementation(() => {
    throw new Error('fixture file read must not happen');
  });
  syncBuiltinESMExports();
  const result = await runExport(f);
  expect(read).not.toHaveBeenCalled();
  expect(Number(/Member export is (\d+) bytes/.exec(result.text)![1])).toBeGreaterThanOrEqual(
    100 * 1024 ** 3
  );
  expect(f.uploads).toEqual([]);
});

it('caps output before a growing file writes over 50 MiB and removes the partial ZIP', async () => {
  const f = await setup();
  const file = join(f.paths.workspaceDir, 'files', 'growing.bin');
  f.put(file, 'x');
  const open = fs.openSync,
    read = fs.readSync,
    write = fs.writeSync;
  let input = -1;
  let output = -1;
  let readBytes = 0;
  let written = 0;
  vi.spyOn(fs, 'openSync').mockImplementation((path, flags, mode) => {
    const fd = open(path, flags, mode);
    if (path === file) input = fd;
    if (String(path).endsWith('.zip')) output = fd;
    return fd;
  });
  vi.spyOn(fs, 'readSync').mockImplementation(((fd, buffer, offset, length, position) => {
    if (fd !== input) return read(fd, buffer, offset, length, position);
    if (readBytes >= 51 * 1024 ** 2) return 0;
    buffer.fill(0, offset, offset + length);
    readBytes += length;
    return length;
  }) as typeof fs.readSync);
  vi.spyOn(fs, 'writeSync').mockImplementation(((
    fd,
    buffer,
    offset = 0,
    length = buffer.length - offset,
    position = null
  ) => {
    const n = write(fd, buffer, offset, length, position);
    if (fd === output) written += n;
    return n;
  }) as typeof fs.writeSync);
  syncBuiltinESMExports();
  const result = await runExport(f);
  expect(result.text).toContain('50 MiB');
  expect(written).toBeLessThanOrEqual(OWNER_FILE_MAX_UPLOAD_BYTES);
  expect(readBytes).toBeLessThanOrEqual(OWNER_FILE_MAX_UPLOAD_BYTES + 64 * 1024);
  expect(f.uploads).toEqual([]);
  expect(
    fs
      .readdirSync(join(f.paths.workspaceDir, 'files'))
      .filter((name) => /^member-export-/.test(name))
  ).toEqual(['member-export-00000000-0000-0000-0000-000000000002.zip']);
});

it('retries short writes until every ZIP chunk is written', async () => {
  const f = await setup();
  const write = fs.writeSync;
  vi.spyOn(fs, 'writeSync').mockImplementation(((
    fd,
    buffer,
    offset = 0,
    length = buffer.length - offset,
    position = null
  ) =>
    write(
      fd,
      buffer,
      offset,
      Math.max(1, Math.floor(length / 2)),
      position
    )) as typeof fs.writeSync);
  syncBuiltinESMExports();
  await runExport(f);
  expect(f.uploads).toHaveLength(1);
  expect(
    strFromU8(unzipSync(f.uploads[0].bytes)[`files/${f.member}/workspace/files/personal.txt`])
  ).toBe('fixture bytes');
});

it.each(['fifo', 'inode', 'ancestor link'] as const)(
  'refuses a file swapped to %s after the walk without a blocking read',
  async (swap) => {
    const f = await setup();
    const target = join(f.paths.workspaceDir, 'files', 'swap.txt');
    f.put(target);
    const open = fs.openSync;
    let swapped = false;
    vi.spyOn(fs, 'openSync').mockImplementation((path, flags, mode) => {
      if (path === target && !swapped) {
        swapped = true;
        expect(Number(flags) & fs.constants.O_NONBLOCK).not.toBe(0);
        if (process.platform === 'darwin') expect(Number(flags) & 0x20000000).not.toBe(0);
        fs.renameSync(target, join(f.paths.workspaceDir, 'original.txt'));
        if (swap === 'fifo') execFileSync('mkfifo', [target]);
        else if (swap === 'inode') fs.writeFileSync(target, 'replacement bytes');
        else {
          const dir = join(f.paths.workspaceDir, 'files');
          fs.renameSync(dir, join(f.paths.workspaceDir, 'moved-files'));
          fs.symlinkSync(join(f.paths.workspaceDir, 'moved-files'), dir);
        }
      }
      return open(path, flags, mode);
    });
    syncBuiltinESMExports();
    const result = await runExport(f);
    expect(swapped).toBe(true);
    expect(f.uploads).toEqual([]);
    expect(result.text).toContain('Export not sent');
  }
);

it('omits outside hard links by name but exports all inside links and erases only the member links', async () => {
  const f = await setup();
  const outside = join(f.home, 'workspace', 'outside.txt');
  f.put(outside, 'outside bytes');
  const external = join(f.paths.workspaceDir, 'files', 'outside-link.txt');
  fs.linkSync(outside, external);
  const inside = join(f.paths.workspaceDir, 'files', 'inside-a.txt');
  f.put(inside, 'inside bytes');
  fs.linkSync(inside, join(f.paths.workspaceDir, 'files', 'inside-b.txt'));
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  const receipt = await f.finish();
  expect(receipt.status).toBe('erased');
  const zip = unzipSync(f.uploads[0].bytes);
  expect(zip[`files/${f.member}/workspace/files/outside-link.txt`]).toBeUndefined();
  for (const name of ['inside-a.txt', 'inside-b.txt'])
    expect(strFromU8(zip[`files/${f.member}/workspace/files/${name}`])).toBe('inside bytes');
  expect(receipt.text).toContain('outside-link.txt');
  expect(fs.existsSync(external)).toBe(false);
  expect(fs.readFileSync(outside, 'utf8')).toBe('outside bytes');
});

it('exports only transcripts/history/journal from managed directories, including retired trees', async () => {
  const f = await setup();
  for (const root of [f.paths.runtimeRoot, join(f.archive, 'runtime')]) {
    for (const path of [
      'claude-config/.claude.json',
      '.codex/auth.json.42.00000000-0000-0000-0000-000000000001.tmp',
      'runtime/session-credential.00000000-0000-0000-0000-000000000001.tmp',
      '.codex/config.toml',
      'codex-runtime/home/account.json',
    ])
      f.put(join(root, path), 'fixture account details');
    for (const path of [
      'claude-config/history.jsonl',
      '.codex/history.jsonl',
      'claude-config/projects/fixture/session.jsonl',
      '.codex/sessions/fixture/session.jsonl',
      'runtime/client-journal.jsonl',
    ])
      f.put(join(root, path), 'fixture transcript');
  }
  fs.linkSync(
    join(f.paths.claudeConfigDir, '.claude.json'),
    join(f.paths.workspaceDir, 'files', 'account-link.json')
  );
  await runExport(f);
  const zip = unzipSync(f.uploads[0].bytes);
  const keys = Object.keys(zip);
  expect(
    Object.values(zip).some((bytes) => strFromU8(bytes).includes('fixture account details'))
  ).toBe(false);
  for (const prefix of [`files/${f.member}`, `files/${basename(f.archive)}/runtime`]) {
    for (const path of [
      'claude-config/history.jsonl',
      '.codex/history.jsonl',
      'claude-config/projects/fixture/session.jsonl',
      '.codex/sessions/fixture/session.jsonl',
      'runtime/client-journal.jsonl',
    ])
      expect(strFromU8(zip[`${prefix}/${path}`])).toBe('fixture transcript');
  }
  expect(keys.some((key) => key.endsWith('.claude.json'))).toBe(false);
});

it('schedules export until settlement and runs it ahead of waiting member turns on the chain', async () => {
  const f = await setup();
  const reset = vi.spyOn(f.conversation(f.member), 'resetSession');
  const stop = vi.spyOn(f.conversation(f.member), 'stop');
  let complete!: () => void;
  f.holdMemberCompletion(
    new Promise<void>((r) => {
      complete = r;
    })
  );
  const request = await f.act('records.export');
  expect(data(request.result).status).toBe('scheduled');
  expect(f.uploads).toEqual([]);
  // Initial session setup may reset the native handle. Only the post-turn job is checked.
  reset.mockClear();
  stop.mockClear();
  const before = f.turns.length;
  const queued = f.message(f.member);
  await Promise.resolve();
  expect(f.turns).toHaveLength(before);
  f.telegram.sendFile.mockImplementationOnce(async (path, _caption, operationId, member) => {
    expect(f.turns).toHaveLength(before);
    const file = validateWorkspaceFile(member.filesRoot, path, OWNER_FILE_MAX_UPLOAD_BYTES, true);
    f.uploads.push({
      bytes: fs.readFileSync(file.path),
      principal: member.access.principalId,
      operationId,
    });
    return { sentAs: 'document', size: file.size, messageId: 'fixture-accepted' };
  });
  complete();
  f.holdMemberCompletion(undefined);
  await f.settled(queued, f.member);
  await f.runtime.surface.memberRecords.idle();
  const receipt = f.receipts.at(-1)!.text;
  expect(reset).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
  expect(receipt).toContain('Export sent');
  expect(receipt).toMatch(/Files: \d+ files, \d+ bytes/);
  expect(
    f.runtime.database.adapter
      .prepare('SELECT content FROM connector_event_index WHERE memory_scope_id=? AND content=?')
      .all(f.member, receipt)
  ).toHaveLength(1);
});

it.each(['failed', 'success'] as const)(
  'keeps queued messages until %s delivery and reports cancellation accurately',
  async (outcome) => {
    const f = await setup();
    const preview = await f.preview();
    let complete!: () => void;
    f.holdMemberCompletion(
      new Promise<void>((r) => {
        complete = r;
      })
    );
    let accept!: () => void;
    let uploading = false;
    const wait = new Promise<void>((r) => {
      accept = r;
    });
    f.telegram.sendFile.mockImplementationOnce(async () => {
      uploading = true;
      await wait;
      if (outcome === 'failed') throw new Error('fixture rejected');
      return { sentAs: 'document', size: 1, messageId: 'fixture-accepted' };
    });
    try {
      await f.confirm(preview.confirmationToken);
      const queued = f.message(f.member);
      const n = f.turns.length;
      complete();
      f.holdMemberCompletion(undefined);
      await vi.waitFor(() => expect(uploading).toBe(true));
      await vi.waitFor(() =>
        expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)).not.toBeNull()
      );
      expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)!.status).toBe('pending');
      expect(f.turns).toHaveLength(n);
      const eraseLedger = f.ledger.eraseTelegramDm.bind(f.ledger);
      let ledgerErased = false;
      vi.spyOn(f.ledger, 'eraseTelegramDm').mockImplementation((dm) => {
        expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(false);
        expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)).toBeNull();
        expect(
          f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
        ).toHaveLength(1);
        const erased = eraseLedger(dm);
        ledgerErased = true;
        return erased;
      });
      const cancel = f.runtime.runtime.mailbox!.cancelQueued.bind(f.runtime.runtime.mailbox!);
      vi.spyOn(f.runtime.runtime.mailbox!, 'cancelQueued').mockImplementation((...args) => {
        expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(false);
        expect(ledgerErased).toBe(false);
        return cancel(...args);
      });
      accept();
      const receipt = await f.finish();
      if (outcome === 'failed') {
        expect(ledgerErased).toBe(false);
        await f.settled(queued, f.member);
        expect(receipt.text).toContain('0 messages');
      } else {
        expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)).toBeNull();
        expect(receipt.text).toContain('1 message');
        expect(f.turns).toHaveLength(n);
      }
    } finally {
      complete();
      f.holdMemberCompletion(undefined);
      accept();
    }
  }
);

it('keeps the step that stopped an erasure when serving the member again also fails', async () => {
  const f = await setup();
  const prepare = f.runtime.database.adapter.prepare.bind(f.runtime.database.adapter);
  let failures = 0;
  vi.spyOn(f.runtime.database.adapter, 'prepare').mockImplementation((sql) => {
    if (failures > 0 && /SELECT kind, status(?:, created_at)? FROM principals/.test(sql)) {
      failures--;
      throw new Error('fixture serve failed');
    }
    return prepare(sql);
  });
  f.telegram.sendFile.mockImplementationOnce(async () => {
    failures = 3;
    throw new Error('fixture rejected');
  });
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  // Each recovery tick retries the re-serve; the receipt names the failure once.
  while (f.receipts.length === 0) {
    f.runtime.surface.memberRecords.recover();
    await f.runtime.surface.memberRecords.idle();
  }
  expect(failures).toBe(0);
  expect(f.receipts).toHaveLength(1);
  expect(f.receipts[0].text).toContain('Erasure stopped at export delivery');
  expect(f.receipts[0].text).toContain('Nothing was erased.');
  expect(f.receipts[0].text.split('serving the member again also failed').length - 1).toBe(1);
  expect(f.receipts[0].text).toContain(
    'serving the member again also failed: fixture serve failed'
  );
});

it('still records a serve failure receipt in the erasure job', async () => {
  const f = await setup();
  const prepare = f.runtime.database.adapter.prepare.bind(f.runtime.database.adapter);
  let fail = false;
  const inject = () => {
    fail = true;
    vi.spyOn(f.runtime.database.adapter, 'prepare').mockImplementation((sql) => {
      if (fail && /SELECT kind, status(?:, created_at)? FROM principals/.test(sql)) {
        fail = false;
        throw new Error('fixture serve failed');
      }
      return prepare(sql);
    });
  };
  const p = await f.preview();
  const rm = fs.rmSync;
  vi.spyOn(fs, 'rmSync').mockImplementation((path, opts) => {
    rm(path, opts);
    if (path === f.paths.runtimeRoot) inject();
  });
  syncBuiltinESMExports();
  await f.confirm(p.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  f.runtime.surface.memberRecords.recover();
  await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
  expect(f.receipts[0].text).toContain('serve');
  expect(f.receipts[0].text).toContain('fixture serve failed');
  expect(
    f.runtime.database.adapter
      .prepare('SELECT content FROM connector_event_index WHERE memory_scope_id=? AND content=?')
      .all(f.member, f.receipts[0].text)
  ).toHaveLength(1);
});

it('keeps deferred messages pending after a transient re-serve failure until a recovery tick succeeds', async () => {
  const f = await setup();
  const preview = await f.preview();
  let release!: () => void;
  let started!: () => void;
  const uploading = new Promise<void>((resolve) => (started = resolve));
  const wait = new Promise<void>((resolve) => (release = resolve));
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    started();
    await wait;
    return send(...args);
  });
  try {
    const result = await f.confirm(preview.confirmationToken);
    await uploading;
    const mailbox = f.runtime.runtime.mailbox!;
    const queued = f.message(f.member, 'fixture deferred during erasure');
    const before = f.turns.length;
    vi.spyOn(f.runtime.runtime, 'servePrincipal').mockImplementationOnce(() => {
      throw new Error('fixture transient service restoration failed');
    });
    release();
    await f.runtime.surface.memberRecords.idle();
    const host = mailbox.readInput(result.commandId, f.member)!;
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(false);
    expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(true);
    expect(f.runtime.surface.memberRecords.excludePrincipals()).toContain(f.member);
    expect(host.status).toBe('pending');
    expect(mailbox.hostJobCheckpoint(host.id)).toMatchObject({ phase: 'receipt' });
    expect(mailbox.readInput(queued, f.member)).toMatchObject({
      status: 'pending',
      payload: { deferredMemberMessage: true },
    });
    expect(f.receipts).toEqual([]);
    const later = f.message(f.member, 'fixture deferred after failed re-serve');
    await f.runtime.runtime.drainOnce();
    expect(mailbox.readInput(later, f.member)?.status).toBe('pending');
    expect(f.turns).toHaveLength(before);
    f.runtime.surface.memberRecords.recover();
    await f.runtime.surface.memberRecords.idle();
    await f.settled(queued, f.member);
    await f.settled(later, f.member);
    expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
    expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(false);
    expect(f.runtime.surface.memberRecords.excludePrincipals()).not.toContain(f.member);
    expect(mailbox.inputStatus(host.id)).toBe('acked');
    expect(mailbox.hostJobCheckpoint(host.id)).toMatchObject({ phase: 'done' });
    expect(f.uploads).toHaveLength(1);
    expect(
      f.runtime.database.adapter.prepare('SELECT command_id FROM principal_erasure_receipts').all()
    ).toEqual([{ command_id: result.commandId }]);
    expect(f.turns.slice(before).map((turn) => turn.prompt)).toEqual([
      expect.stringContaining('fixture deferred during erasure'),
      expect.stringContaining('fixture deferred after failed re-serve'),
    ]);
    await f.settled(f.message(f.member), f.member);
  } finally {
    release();
  }
});

it('does not re-serve a member from an export upload outside the exclusive lane', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    f.runtime.runtime.unservePrincipal(f.member);
    return send(...args);
  });
  const result = await runExport(f);
  expect(result.text).toContain('Export sent:');
  expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(false);
  expect(() => f.runtime.memberIntake(f.member)).toThrow('Member session is not served');
  await f.runtime.serveMember(f.member);
  expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
});

it('keeps a completed erasure carrier excluded until boot re-serving succeeds', async () => {
  const f = await setup();
  const preview = await f.preview();
  const result = await f.confirm(preview.confirmationToken);
  await f.finish();
  const host = f.runtime.runtime.mailbox!.readInput(result.commandId, f.member)!;
  f.runtime.database.adapter
    .prepare("UPDATE mailbox_inputs SET status='pending' WHERE id=?")
    .run(host.id);
  f.blockDelivery(true);
  await f.restart();
  vi.spyOn(f.runtime.runtime, 'servePrincipal').mockImplementationOnce(() => {
    throw new Error('fixture completed carrier service restoration failed');
  });
  f.blockDelivery(false);
  f.runtime.surface.memberRecords.recover();
  await f.runtime.surface.memberRecords.idle();
  expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(true);
  expect(f.runtime.surface.memberRecords.excludePrincipals()).toContain(f.member);
  expect(f.runtime.runtime.mailbox!.inputStatus(host.id)).toBe('pending');
  const queued = f.message(f.member);
  f.runtime.surface.memberRecords.recover();
  await f.runtime.surface.memberRecords.idle();
  await f.settled(queued, f.member);
  expect(f.runtime.runtime.servesPrincipal(f.member)).toBe(true);
  expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(false);
  expect(f.runtime.runtime.mailbox!.inputStatus(host.id)).toBe('acked');
  expect(f.receipts).toHaveLength(1);
  expect(f.uploads).toHaveLength(1);
});

it('tells the member an export settled during stop did not run instead of dropping it', async () => {
  const f = await setup();
  let release!: () => void;
  f.holdMemberCompletion(
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  const request = await f.act('records.export', {});
  f.runtime.beginStop();
  release();
  f.holdMemberCompletion(undefined);
  await f.settled(request.ref, f.member);
  await f.runtime.surface.memberRecords.idle();
  expect(f.telegram.sendFile).not.toHaveBeenCalled();
  expect(f.receipts.at(-1)?.text).toContain('Export did not run because MAMA was restarting');
});

it('keeps a confirmation that settles during stop and resumes the same job on boot', async () => {
  const f = await setup();
  const p = await f.preview();
  let release!: () => void;
  f.holdMemberCompletion(
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  const request = await f.act('records.erase', { confirmationToken: p.confirmationToken });
  const commandId = data(request.result).commandId;
  const queued = f.message(f.member);
  f.runtime.beginStop();
  release();
  f.holdMemberCompletion(undefined);
  await f.settled(request.ref, f.member);
  expect(f.telegram.sendFile).not.toHaveBeenCalled();
  expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)?.status).toBe('pending');
  expect(f.runtime.runtime.mailbox!.readInput(commandId, f.member)?.status).toBe('pending');
  await f.restart();
  const receipt = await f.finish();
  expect(receipt.commandId).toBe(commandId);
  expect(f.uploads).toHaveLength(1);
  expect(
    f.runtime.database.adapter.prepare('SELECT command_id FROM principal_erasure_receipts').all()
  ).toEqual([{ command_id: commandId }]);
  await f.restart();
  await f.runtime.surface.memberRecords.idle();
  expect(f.uploads).toHaveLength(1);
  expect(f.receipts).toHaveLength(1);
});

it('keeps records and asks the member to check an uncertain upload before asking again', async () => {
  const f = await setup();
  const p = await f.preview();
  f.telegram.sendFile.mockImplementationOnce(async (_path, _caption, operationId) => {
    f.ledger.claim(`file:${operationId}`, {
      deliveryTarget: `telegram:${f.memberDm}`,
      payloadIdentity: 'a'.repeat(64),
    });
    f.ledger.markFailed(`file:${operationId}`);
    throw new Error('fixture upload timed out');
  });
  await f.confirm(p.confirmationToken);
  const receipt = await f.finish();
  expect(receipt.status).toBe('failed');
  expect(receipt.text).toContain('No file was resent');
  expect(receipt.text).toContain('confirm it in a later member message');
  expect(receipt.text).not.toContain('Make a new erasure request');
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
});

it.each(['dead', 'uncertain'] as const)(
  'drops a scheduled export on %s and permits the next member turn',
  async (outcome) => {
    const f = await setup();
    f.finishMemberTurn(outcome === 'dead' ? 'before_acceptance' : 'after_acceptance');
    const request = await f.act('records.export');
    expect(data(request.result).status).toBe('scheduled');
    await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
    expect(f.receipts[0].text).toContain(
      'Export did not run because the requesting turn did not complete'
    );
    expect(f.receipts[0].text).toContain(outcome);
    expect(f.uploads).toEqual([]);
    await f.settled(f.message(f.member), f.member);
    expect(
      f.runtime.database.adapter
        .prepare('SELECT content FROM connector_event_index WHERE memory_scope_id=? AND content=?')
        .all(f.member, f.receipts[0].text)
    ).toHaveLength(1);
  }
);

it.each(['export', 'erase'] as const)(
  'finishes %s on its own chain while other member and common turns run',
  async (kind) => {
    const f = await setup();
    let release!: () => void;
    const running = new Promise<void>((resolve) => (release = resolve));
    f.blockOwner(running);
    f.blockPrincipal(f.managingOwner, running);
    const common = f.message('owner');
    const other = f.message(f.managingOwner);
    try {
      await vi.waitFor(() =>
        expect(f.turns.map((t) => t.principal)).toEqual(
          expect.arrayContaining(['owner', f.managingOwner])
        )
      );
      if (kind === 'export') await runExport(f);
      else {
        const preview = await f.preview();
        await f.confirm(preview.confirmationToken);
        await f.finish();
      }
      expect(f.uploads).toHaveLength(1);
      expect(f.runtime.runtime.mailbox!.readInput(common, 'owner')?.status).toBe('claimed');
      expect(f.runtime.runtime.mailbox!.readInput(other, f.managingOwner)?.status).toBe('claimed');
    } finally {
      release();
      await f.settled(common);
      await f.settled(other, f.managingOwner);
    }
  }
);

it('cancels a durable erasure after a crash before the confirming turn settles', async () => {
  const f = await setup();
  const p = await f.preview();
  let release!: () => void;
  f.holdPrincipalCompletion(
    f.member,
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  const request = await f.act('records.erase', { confirmationToken: p.confirmationToken });
  const command = data(request.result).commandId;
  await f.crashRestart(() => {
    release();
    f.holdPrincipalCompletion(f.member, undefined);
  });
  await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts[0].operationId).toBe(`${command}:receipt`);
  expect(f.receipts[0].text).toContain('Erasure did not run');
  // Core alone reconciles the uncertain native input; cancellation keeps its records intact.
  expect(f.runtime.runtime.mailbox!.readInput(request.ref, f.member)).toMatchObject({
    status: 'claimed',
    nativeDelivery: { state: 'uncertain' },
  });
  expect(f.uploads).toEqual([]);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  expect(
    f.runtime.database.adapter.prepare('SELECT command_id FROM principal_erasure_receipts').all()
  ).toEqual([]);
});

it('cancels after a crash between persisting native uncertainty and notifying the erasure job', async () => {
  const f = await setup();
  const preview = await f.preview();
  const snapshot = join(f.home, 'uncertain-confirmation-crash.db');
  const journal = f.runtime.runtime.mailbox!.nativeInputs;
  const uncertain = journal.uncertain.bind(journal);
  vi.spyOn(journal, 'uncertain').mockImplementationOnce((id, reason) => {
    uncertain(id, reason);
    f.snapshotCrash(snapshot);
    f.runtime.beginStop();
  });
  f.finishMemberTurn('after_acceptance');
  const request = await f.confirm(preview.confirmationToken);
  await vi.waitFor(() => expect(fs.existsSync(snapshot)).toBe(true));
  await f.crashRestart(() => {}, snapshot);
  await f.runtime.surface.memberRecords.idle();
  const mailbox = f.runtime.runtime.mailbox!;
  const host = mailbox.readInput(request.commandId, f.member)!;
  expect(mailbox.hostJobCheckpoint(host.id)).toMatchObject({ phase: 'done' });
  expect(f.receipts[0].text).toContain('Erasure did not run');
  expect(f.receipts[0].text).toContain('uncertain');
  expect(f.uploads).toEqual([]);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  expect(
    f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
  ).toEqual([]);
  await f.settled(f.message(f.member), f.member);
});

it.each([
  'dead',
  'prepared',
  'dispatching',
  'missing journal',
  'missing input',
  'settled but claimed',
])('cancels a confirmed erasure recovered with %s confirmation', async (outcome) => {
  const f = await setup();
  const preview = await f.preview();
  let release!: () => void;
  f.holdPrincipalCompletion(f.member, new Promise<void>((resolve) => (release = resolve)));
  const request = await f.act('records.erase', { confirmationToken: preview.confirmationToken });
  const command = data(request.result).commandId;
  const db = f.runtime.database.adapter;
  const input = f.runtime.runtime.mailbox!.readInput(request.ref, f.member)!;
  if (outcome === 'missing input')
    db.prepare('DELETE FROM mailbox_inputs WHERE id=?').run(input.id);
  else if (outcome === 'missing journal')
    db.prepare('DELETE FROM native_input_deliveries WHERE input_id=?').run(input.id);
  else if (outcome === 'dead')
    db.prepare("UPDATE mailbox_inputs SET status='dead' WHERE id=?").run(input.id);
  else
    db.prepare('UPDATE native_input_deliveries SET state=? WHERE input_id=?').run(
      outcome === 'settled but claimed' ? 'settled' : outcome,
      input.id
    );
  f.blockDelivery(true);
  await f.crashRestart(() => {
    release();
    f.holdPrincipalCompletion(f.member, undefined);
  });
  // Boot repairs a settled journal's mailbox acknowledgement. Also exercise a recovery tick
  // encountering an inconsistent mailbox row after that repair.
  if (outcome === 'settled but claimed')
    f.runtime.database.adapter
      .prepare("UPDATE mailbox_inputs SET status='claimed' WHERE id=?")
      .run(input.id);
  f.blockDelivery(false);
  f.runtime.surface.memberRecords.recover();
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts[0].operationId).toBe(`${command}:receipt`);
  expect(f.receipts[0].text).toContain('Erasure did not run');
  expect(f.uploads).toEqual([]);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  expect(
    f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
  ).toEqual([]);
});

it('resumes a confirmed erasure after a crash with a settled and acked confirmation', async () => {
  const f = await setup();
  const preview = await f.preview();
  const snapshot = join(f.home, 'settled-confirmation-crash.db');
  const journal = f.runtime.runtime.mailbox!.nativeInputs;
  const settle = journal.settle.bind(journal);
  vi.spyOn(journal, 'settle').mockImplementationOnce((id, reconciled) => {
    settle(id, reconciled);
    f.snapshotCrash(snapshot);
    f.runtime.beginStop();
  });
  const request = await f.confirm(preview.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  await f.crashRestart(() => {}, snapshot);
  const receipt = await f.finish();
  expect(receipt.commandId).toBe(request.commandId);
  expect(receipt.status).toBe('erased');
  expect(f.uploads).toHaveLength(1);
});

it.each(['delivered', 'uncertain', 'missing receipt'] as const)(
  'reconciles a %s export file ledger after a crash before the next job checkpoint',
  async (outcome) => {
    const f = await setup();
    const snapshot = join(f.home, 'export-crash.db');
    const send = f.telegram.sendFile.getMockImplementation()!;
    f.telegram.sendFile.mockImplementationOnce(async (...args) => {
      let result;
      if (outcome !== 'uncertain') {
        result = await send(...args);
        if (outcome === 'missing receipt') f.ledger.eraseTelegramDm(f.memberDm);
      } else
        f.ledger.claim(`file:${args[2]}`, {
          deliveryTarget: `telegram:${f.memberDm}`,
          payloadIdentity: 'f'.repeat(64),
        });
      f.snapshotCrash(snapshot);
      f.runtime.beginStop();
      if (outcome === 'uncertain') throw new Error('fixture interrupted upload');
      return result!;
    });
    const p = await f.preview();
    await f.confirm(p.confirmationToken);
    await f.runtime.surface.memberRecords.idle();
    await f.crashRestart(() => {}, snapshot);
    const result = await f.finish();
    expect(f.telegram.sendFile).toHaveBeenCalledOnce();
    if (outcome === 'delivered') {
      expect(result.status).toBe('erased');
      expect(f.uploads).toHaveLength(1);
      expect(
        f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
      ).toHaveLength(1);
    } else {
      expect(result.status).toBe('failed');
      expect(result.text).toContain('Nothing was erased');
      expect(result.text).toContain('No file was resent');
      expect(result.text).toContain('confirm it in a later member message');
      expect(f.uploads).toHaveLength(outcome === 'missing receipt' ? 1 : 0);
      expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
      expect(
        f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
      ).toEqual([]);
    }
  }
);

it('recovers a delivered final receipt into the member chat exactly once after a crash', async () => {
  const f = await setup();
  const snapshot = join(f.home, 'receipt-crash.db');
  const send = f.telegram.sendMemberText.getMockImplementation()!;
  f.telegram.sendMemberText.mockImplementationOnce(async (...args) => {
    const accepted = await send(...args);
    f.snapshotCrash(snapshot);
    f.runtime.beginStop();
    return accepted;
  });
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await f.finish();
  const mkdir = fs.mkdirSync;
  let failedService = false;
  vi.spyOn(fs, 'mkdirSync').mockImplementation((...args) => {
    if (!failedService && String(args[0]).startsWith(f.paths.runtimeRoot)) {
      failedService = true;
      throw new Error('fixture service restoration after delivered receipt failed');
    }
    return mkdir(...args);
  });
  syncBuiltinESMExports();
  await f.crashRestart(() => {}, snapshot);
  await f.runtime.surface.memberRecords.idle();
  expect(failedService).toBe(true);
  expect(f.runtime.surface.memberRecords.isBlocked(f.member)).toBe(true);
  f.runtime.surface.memberRecords.recover();
  await f.runtime.surface.memberRecords.idle();
  const text = f.receipts[0].text;
  expect(f.telegram.sendMemberText).toHaveBeenCalledOnce();
  expect(
    f.runtime.database.adapter
      .prepare(
        "SELECT content FROM connector_event_index WHERE memory_scope_id=? AND content=? AND json_extract(metadata_json,'$.deliveryVerified')=1"
      )
      .all(f.member, text)
  ).toHaveLength(1);
  await f.restart();
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts).toHaveLength(1);
  expect(
    f.runtime.database.adapter
      .prepare('SELECT content FROM connector_event_index WHERE memory_scope_id=? AND content=?')
      .all(f.member, text)
  ).toHaveLength(1);
});

it('retries a receipt that failed before claiming after restart without exporting or erasing again', async () => {
  const f = await setup();
  f.telegram.sendMemberText.mockRejectedValueOnce(new Error('fixture disconnected before claim'));
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts).toEqual([]);
  await f.restart();
  await f.finish();
  expect(f.uploads).toHaveLength(1);
  expect(f.receipts).toHaveLength(1);
  expect(
    f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
  ).toHaveLength(1);
});

it('runs another DM, a common delta and another host job while every erasing-member row stays unclaimed', async () => {
  const f = await setup();
  let release!: () => void;
  let started!: () => void;
  const uploading = new Promise<void>((resolve) => {
    started = resolve;
  });
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    started();
    await wait;
    return send(...args);
  });
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  await uploading;
  let drain: Promise<unknown> | undefined;
  try {
    const pending = f.message(f.member);
    const other = f.message(f.managingOwner);
    const mailbox = f.runtime.runtime.mailbox!;
    for (const id of [f.member, f.managingOwner])
      mailbox.enqueue({
        id: `fixture-host:${id}`,
        kind: 'host_job',
        principalId: id,
        channelKey: 'member-management',
        occurredAt: Date.now(),
        payload: {
          action: 'manage.member.grant',
          input: { principalId: id, scopeKind: 'project', scopeId: 'fixture-scope' },
          callerPrincipalId: f.managingOwner,
        },
      });
    const principals = createPrincipalRepository(f.runtime.database.adapter);
    const third = principals.registerMember({
      connector: 'telegram',
      namespace: 'private',
      externalId: 'fixture-resume-during-erasure',
      now: 3,
    });
    principals.suspend(third, 4);
    mailbox.enqueue({
      id: 'fixture-resume-during-erasure',
      kind: 'host_job',
      principalId: third,
      channelKey: 'member-management',
      occurredAt: Date.now(),
      payload: {
        action: 'manage.member.resume',
        input: { principalId: third },
        callerPrincipalId: f.managingOwner,
      },
    });
    const commonBefore = f.turns.filter((turn) => turn.principal === 'owner').length;
    const delta = {
      kind: 'source_delta' as const,
      collector: 'fixture',
      channel: 'fixture:replay',
      refs: [],
      preview: [],
      coalesceKey: 'fixture-delta',
      occurredAt: 10,
      replay: {
        runId: 'fixture-run',
        windowId: 'fixture-window',
        windowStartMs: 10,
        windowEndMs: 20,
      },
    };
    const accepted = f.runtime.acceptSourceDelta(delta);
    drain = f.runtime.runtime.drainOnce();
    await vi.waitFor(() =>
      expect(mailbox.readInput('fixture-resume-during-erasure', third)?.status).toBe('acked')
    );
    await f.settled(other, f.managingOwner);
    await vi.waitFor(() => expect(mailbox.inputStatus(Number(accepted.inputId))).toBe('acked'));
    await vi.waitFor(() =>
      expect(mailbox.readInput(`fixture-host:${f.managingOwner}`, f.managingOwner)?.status).toBe(
        'acked'
      )
    );
    for (const ref of [pending, `fixture-host:${f.member}`]) {
      expect(mailbox.readInput(ref, f.member)?.status).toBe('pending');
      expect(mailbox.readInput(ref, f.member)?.attempts).toBe(0);
    }
    expect(f.turns.filter((turn) => turn.principal === 'owner')).toHaveLength(commonBefore + 1);
  } finally {
    release();
    await drain;
  }
  await f.finish();
});

it('resumes a crash after the core erasure receipt without sending the export or erasing core twice', async () => {
  const f = await setup();
  const snapshot = join(f.home, 'core-erasure-crash.db');
  vi.spyOn(RawStore.prototype, 'eraseScope').mockImplementationOnce(() => {
    f.snapshotCrash(snapshot);
    f.runtime.beginStop();
    throw new Error('fixture crash before raw deletion');
  });
  const p = await f.preview();
  const confirm = await f.confirm(p.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  await f.crashRestart(() => {}, snapshot);
  const receipt = await f.finish();
  expect(receipt.status).toBe('erased');
  expect(receipt.commandId).toBe(confirm.commandId);
  expect(f.uploads).toHaveLength(1);
  expect(f.receipts).toHaveLength(1);
  expect(
    f.runtime.database.adapter.prepare('SELECT command_id FROM principal_erasure_receipts').all()
  ).toEqual([{ command_id: confirm.commandId }]);
  const raw = new RawStore(join(f.home, 'raw'));
  try {
    const remaining = raw.exportScope('chat', 'user', f.member);
    expect(remaining.raw_items).toHaveLength(2); // Only the new host receipt exchange.
  } finally {
    raw.close();
  }
});

it('still refuses a preview token lost to restart without creating an erasure carrier', async () => {
  const f = await setup();
  const preview = await f.preview();
  await f.restart();
  expect(
    (await f.act('records.erase', { confirmationToken: preview.confirmationToken })).result
  ).toMatchObject({ status: 'failed', error: { kind: 'denied' } });
  expect(
    f.runtime.database.adapter
      .prepare("SELECT * FROM mailbox_inputs WHERE channel_key='member-erasure'")
      .all()
  ).toEqual([]);
  expect(f.uploads).toEqual([]);
});

it('does not report rolled-back connector deletes when core erasure fails', async () => {
  const f = await setup();
  const before = f.runtime.database.adapter
    .prepare('SELECT source_id FROM connector_event_index WHERE memory_scope_id=?')
    .all(f.member);
  const prepare = f.runtime.database.adapter.prepare.bind(f.runtime.database.adapter);
  let fail = false;
  vi.spyOn(f.runtime.database.adapter, 'prepare').mockImplementation((sql) => {
    if (fail && /FROM principal_erasure_receipts WHERE command_id/.test(sql)) {
      fail = false;
      throw new Error('fixture core transaction failed');
    }
    return prepare(sql);
  });
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    const delivered = await send(...args);
    fail = true;
    return delivered;
  });
  const p = await f.preview();
  await f.confirm(p.confirmationToken);
  const receipt = await f.finish();
  expect(receipt.failedStep).toBe('personal_records');
  expect(receipt.product.connector_event_index ?? 0).toBe(0);
  const remaining = f.runtime.database.adapter
    .prepare('SELECT source_id FROM connector_event_index WHERE memory_scope_id=?')
    .all(f.member);
  for (const row of before) expect(remaining).toContainEqual(row);
});

it('cancels the durable erasure when shutdown interrupts a failed confirming model turn', async () => {
  const f = await setup();
  const p = await f.preview();
  let release!: () => void;
  f.holdPrincipalCompletion(
    f.member,
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  f.finishMemberTurn('after_acceptance');
  const confirmation = await f.confirm(p.confirmationToken);
  f.runtime.beginStop();
  release();
  f.holdPrincipalCompletion(f.member, undefined);
  await f.runtime.drain();
  expect(f.runtime.runtime.mailbox!.readInput(confirmation.commandId, f.member)?.status).toBe(
    'pending'
  );
  expect(f.uploads).toEqual([]);
  await f.restart();
  await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts[0].operationId).toBe(`${confirmation.commandId}:receipt`);
  expect(f.receipts[0].text).toContain('Erasure did not run');
  expect(f.uploads).toEqual([]);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  expect(
    f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
  ).toEqual([]);
});

it('recovers the cancellation receipt when its send failed before claiming', async () => {
  const f = await setup();
  const preview = await f.preview();
  f.telegram.sendMemberText.mockRejectedValueOnce(
    new Error('fixture cancellation receipt disconnected')
  );
  f.finishMemberTurn('after_acceptance');
  const confirmation = await f.confirm(preview.confirmationToken);
  await vi.waitFor(() => expect(f.telegram.sendMemberText).toHaveBeenCalledOnce());
  await f.runtime.surface.memberRecords.idle();
  await f.restart();
  await vi.waitFor(() => expect(f.receipts).toHaveLength(1));
  await f.runtime.surface.memberRecords.idle();
  expect(f.receipts[0].text).toContain('Erasure did not run');
  expect(f.uploads).toEqual([]);
  expect(
    f.runtime.database.adapter.prepare('SELECT * FROM principal_erasure_receipts').all()
  ).toEqual([]);
  expect(fs.existsSync(join(f.paths.workspaceDir, 'files', 'personal.txt'))).toBe(true);
  expect(
    f.runtime.database.adapter
      .prepare('SELECT content FROM connector_event_index WHERE source_entity_id=?')
      .all(`host:${confirmation.commandId}:reply`)
  ).toHaveLength(1);
});

it('holds a new message outside personal projections when resuming an already committed core erasure', async () => {
  const f = await setup();
  const snapshot = join(f.home, 'late-message-crash.db');
  vi.spyOn(RawStore.prototype, 'eraseScope').mockImplementationOnce(() => {
    f.snapshotCrash(snapshot);
    f.runtime.beginStop();
    throw new Error('fixture crash before raw deletion');
  });
  const preview = await f.preview();
  await f.confirm(preview.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  f.blockDelivery(true);
  await f.crashRestart(() => {}, snapshot);
  const queued = f.message(f.member, 'fixture message received while resuming erasure');
  expect(f.runtime.runtime.mailbox!.readInput(queued, f.member)?.status).toBe('pending');
  expect(
    f.runtime.database.adapter
      .prepare('SELECT source_id FROM connector_event_index WHERE source_id=?')
      .get(queued)
  ).toBeUndefined();
  f.blockDelivery(false);
  f.runtime.surface.memberRecords.recover();
  await f.finish();
  await f.settled(queued, f.member);
  expect(
    f.runtime.database.adapter.prepare('SELECT command_id FROM principal_erasure_receipts').all()
  ).toHaveLength(1);
  expect(
    f.runtime.database.adapter
      .prepare('SELECT content FROM connector_event_index WHERE source_id=?')
      .get(queued)
  ).toEqual({ content: 'fixture message received while resuming erasure' });
  expect(f.uploads).toHaveLength(1);
});

it('resumes a confirmed erasure when stop interrupts retirement after launch', async () => {
  const f = await setup();
  const preview = await f.preview();
  const unserve = f.runtime.runtime.unservePrincipal.bind(f.runtime.runtime);
  vi.spyOn(f.runtime.runtime, 'unservePrincipal').mockImplementationOnce((id) => {
    f.runtime.beginStop();
    unserve(id);
  });
  const result = await f.confirm(preview.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  const host = f.runtime.runtime.mailbox!.readInput(result.commandId, f.member)!;
  expect(f.runtime.runtime.mailbox!.hostJobCheckpoint(host.id)).toMatchObject({
    phase: 'confirmed',
  });
  expect(f.receipts).toEqual([]);
  await f.restart();
  expect((await f.finish()).status).toBe('erased');
  expect(f.uploads).toHaveLength(1);
});

it('keeps a delivered erasure checkpoint when stop interrupts boot retirement', async () => {
  const f = await setup();
  const send = f.telegram.sendFile.getMockImplementation()!;
  f.telegram.sendFile.mockImplementationOnce(async (...args) => {
    const result = await send(...args);
    f.runtime.beginStop();
    return result;
  });
  const preview = await f.preview();
  const result = await f.confirm(preview.confirmationToken);
  await f.runtime.surface.memberRecords.idle();
  f.blockDelivery(true);
  await f.restart();
  const host = f.runtime.runtime.mailbox!.readInput(result.commandId, f.member)!;
  expect(f.runtime.runtime.mailbox!.hostJobCheckpoint(host.id)).toMatchObject({
    phase: 'delivered',
  });
  const unserve = f.runtime.runtime.unservePrincipal.bind(f.runtime.runtime);
  vi.spyOn(f.runtime.runtime, 'unservePrincipal').mockImplementationOnce((id) => {
    f.runtime.beginStop();
    unserve(id);
  });
  f.blockDelivery(false);
  f.runtime.surface.memberRecords.recover();
  await f.runtime.surface.memberRecords.idle();
  expect(f.runtime.runtime.mailbox!.hostJobCheckpoint(host.id)).toMatchObject({
    phase: 'delivered',
  });
  expect(f.receipts).toEqual([]);
  await f.restart();
  expect((await f.finish()).status).toBe('erased');
  expect(f.uploads).toHaveLength(1);
});

it.each(['uncertain ledger', 'crash before claim'] as const)(
  // An uncertain claimed send is final (recorded unverified); an unclaimed one never reached
  // Telegram, so the resumed job sends it again.
  'finishes erasure and unblocks intake after %s',
  async (outcome) => {
    const f = await setup();
    const snapshot = join(f.home, 'unverified-receipt.db');
    f.telegram.sendMemberText.mockImplementationOnce(async (_access, text, operationId) => {
      if (outcome === 'uncertain ledger') {
        const key = outboundLedgerKey(operationId);
        f.ledger.claim(key, {
          deliveryTarget: `telegram:${f.memberDm}`,
          payloadIdentity: 'b'.repeat(64),
        });
        f.ledger.markReady(key, text, 'html-v1');
        f.ledger.markDeliveryProgress(key, 0, true);
      } else {
        f.snapshotCrash(snapshot);
        f.runtime.beginStop();
      }
      throw new Error('fixture interrupted receipt');
    });
    const preview = await f.preview();
    const result = await f.confirm(preview.confirmationToken);
    await f.runtime.surface.memberRecords.idle();
    if (outcome === 'crash before claim') await f.crashRestart(() => {}, snapshot);
    for (let i = 0; i < 3; i++) {
      f.runtime.surface.memberRecords.recover();
      await f.runtime.surface.memberRecords.idle();
    }
    const host = f.runtime.runtime.mailbox!.readInput(result.commandId, f.member)!;
    expect(host.status).toBe('acked');
    const resent = outcome === 'crash before claim';
    expect(f.runtime.runtime.mailbox!.hostJobCheckpoint(host.id)).toMatchObject({
      phase: 'done',
      receiptDelivered: resent,
    });
    expect(f.telegram.sendMemberText).toHaveBeenCalledTimes(resent ? 2 : 1);
    expect(f.runtime.surface.memberRecords.excludePrincipals()).not.toContain(f.member);
    expect(
      f.runtime.database.adapter
        .prepare(
          "SELECT content FROM connector_event_index WHERE source_entity_id=? AND memory_scope_id=? AND json_extract(metadata_json,'$.deliveryVerified')=?"
        )
        .all(`host:${result.commandId}:reply`, f.member, resent ? 1 : 0)
    ).toHaveLength(1);
    const next = f.message(f.member);
    await f.settled(next, f.member);
  }
);

it('drops the archive inventory and omitted file paths from the completed checkpoint', async () => {
  const f = await setup();
  const preview = await f.preview();
  const result = await f.confirm(preview.confirmationToken);
  await f.finish();
  const host = f.runtime.runtime.mailbox!.readInput(result.commandId, f.member)!;
  const state = f.runtime.runtime.mailbox!.hostJobCheckpoint(host.id)!;
  expect(state.phase).toBe('done');
  expect(state).not.toHaveProperty('archive');
  expect(JSON.stringify(state)).not.toContain('fileSnapshot');
});

it('does not quarantine a claimed uncertain confirmation on recovery ticks', async () => {
  const f = await setup();
  const preview = await f.preview();
  let release!: () => void;
  f.holdPrincipalCompletion(
    f.member,
    new Promise<void>((resolve) => {
      release = resolve;
    })
  );
  const request = await f.act('records.erase', { confirmationToken: preview.confirmationToken });
  f.blockDelivery(true);
  await f.crashRestart(() => {
    release();
    f.holdPrincipalCompletion(f.member, undefined);
  });
  const mailbox = f.runtime.runtime.mailbox!;
  const confirmation = mailbox.readInput(request.ref, f.member)!;
  expect(confirmation.status).toBe('claimed');
  const quarantine = vi.spyOn(mailbox, 'quarantine');
  f.blockDelivery(false);
  f.runtime.surface.memberRecords.recover();
  expect(quarantine).not.toHaveBeenCalledWith(confirmation.id, expect.anything());
  expect(mailbox.inputStatus(confirmation.id)).toBe('claimed');
  await f.runtime.surface.memberRecords.idle();
});

it('gives export instructions without an erasure preview for uncertain plain exports', async () => {
  const f = await setup();
  f.telegram.sendFile.mockImplementationOnce(async (_path, _caption, operationId) => {
    f.ledger.claim(`file:${operationId}`, {
      deliveryTarget: `telegram:${f.memberDm}`,
      payloadIdentity: 'c'.repeat(64),
    });
    f.ledger.markReady(`file:${operationId}`, 'fixture export');
    f.ledger.markDeliveryProgress(`file:${operationId}`, 0, true);
    throw new Error('fixture uncertain export');
  });
  await runExport(f);
  const receipt = f.receipts.at(-1)!.text;
  expect(receipt).toContain('No file was resent');
  expect(receipt).not.toMatch(/preview|confirm/i);
  expect(receipt).toContain('export');
});
