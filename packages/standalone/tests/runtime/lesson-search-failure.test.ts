import { expect, it, vi } from 'vitest';
import { fixture } from '../helpers/member-runtime.js';

it('logs a lesson search that did not complete and runs the turn in every conversation', async () => {
  const f = await fixture();
  const { surface } = f.runtime;
  const call = surface.hostToolCall;
  vi.spyOn(surface, 'hostToolCall').mockImplementation(async (name, ...rest) =>
    name === 'memory.search'
      ? {
          status: 'failed',
          error: { code: 'fixture_failure', message: 'fixture search failure', retryable: false },
        }
      : call(name, ...rest)
  );
  const failuresOf = async (turn: () => Promise<void>) => {
    f.lessonFailures.length = 0;
    const before = f.turns.length;
    await turn();
    expect(f.turns).toHaveLength(before + 1);
    return [...f.lessonFailures];
  };
  const failed = 'memory.search failed';
  expect(await failuresOf(() => f.settled(f.message('owner')))).toEqual([failed]);
  // A DM ranks the person's own guidance and the common rules or skills in two searches.
  for (const person of [f.member, f.managingOwner])
    expect(await failuresOf(() => f.settled(f.message(person), person))).toEqual([failed, failed]);
  // This room has no granted partition, so it searches nothing.
  expect(await failuresOf(() => f.settled(f.roomMessage(), f.member))).toEqual([]);
  const grant = { principalId: f.member, scopeKind: 'project', scopeId: 'fixture-partition' };
  expect(await f.manage('grant', grant)).toMatchObject({ status: 'completed' });
  expect(await failuresOf(() => f.settled(f.roomMessage(), f.member))).toEqual([failed]);
});
