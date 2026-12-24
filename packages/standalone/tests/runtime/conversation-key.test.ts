import { expect, it } from 'vitest';
import { conversationKey, personalRunKey, sessionRun } from '../../src/runtime/conversation-key.js';

const person = { kind: 'member' as const, principalId: 'principal_fixture' };

// Stored sessions and Codex threads are found by these strings: a changed key loses them.
it.each([
  [{ kind: 'common' as const }, 'owner:runtime'],
  [person, 'member:principal_fixture:runtime'],
  [{ ...person, room: '-100200' }, 'member:principal_fixture:room:telegram:-100200'],
])('keeps the stored key of %j and reads it back', (target, key) => {
  expect(conversationKey(target)).toBe(key);
  expect(sessionRun(key)).toEqual({ target, run: 'conversation' });
});

it('reads the runs that keep a context of their own', () => {
  expect(sessionRun('owner:replay')).toEqual({ target: { kind: 'common' }, run: 'replay' });
  expect(sessionRun('owner:probe')).toEqual({ target: { kind: 'common' }, run: 'probe' });
  const job = personalRunKey('principal_fixture', 'job', 'fixture-job');
  expect(job).toBe('member:principal_fixture:job:fixture-job');
  expect(sessionRun(job)).toEqual({ target: person, run: 'job' });
  // A notice's stimulus id has colons of its own.
  const notice = personalRunKey('principal_fixture', 'notice', 'notice:fixture:1');
  expect(notice).toBe('member:principal_fixture:notice:notice:fixture:1');
  expect(sessionRun(notice)).toEqual({ target: person, run: 'notice' });
});

it.each([
  'fixture',
  'owner:other',
  'member:principal_fixture',
  'member:principal_fixture:other',
  'member:principal_fixture:room:telegram:',
  'member:principal_fixture:room:discord:1',
])('refuses a key no conversation has: %s', (key) => {
  expect(() => sessionRun(key)).toThrow(`Unknown conversation session key: ${key}`);
});
