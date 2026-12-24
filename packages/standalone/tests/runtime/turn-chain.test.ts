import { expect, it, vi } from 'vitest';
import { createSerialTurnChain, createTurnChains } from '../../src/runtime/turn-chain.js';

it('holds queued turns until settlement and lets the host job take the next slot', async () => {
  const chain = createSerialTurnChain();
  const events: string[] = [];
  let finish!: () => void;
  const gate = new Promise<void>((r) => {
    finish = r;
  });
  const active = chain(async () => {
    events.push('turn');
    await gate;
  });
  await Promise.resolve();
  const release = chain.hold();
  const queued = chain(async () => {
    events.push('queued');
  });
  finish();
  await active;
  expect(events).toEqual(['turn']);
  const job = chain.next(async () => {
    events.push('host');
  });
  release();
  await Promise.all([queued, job]);
  expect(events).toEqual(['turn', 'host', 'queued']);
});

it('drains running work, serializes exclusive changes and holds even newly seen principals until failure releases them', async () => {
  const chains = createTurnChains('owner');
  const events: string[] = [];
  let finishTurn!: () => void;
  let finishChange!: () => void;
  const turnGate = new Promise<void>((resolve) => {
    finishTurn = resolve;
  });
  const changeGate = new Promise<void>((resolve) => {
    finishChange = resolve;
  });
  const running = chains.turnChain('fixture-first')(async () => {
    events.push('turn');
    await turnGate;
  });
  const change = chains.exclusive(async () => {
    events.push('change');
    await changeGate;
    throw new Error('fixture change failed');
  });
  const failed = expect(change).rejects.toThrow('fixture change failed');
  const second = chains.exclusive(async () => {
    events.push('second change');
  });
  const queued = chains.turnChain('fixture-first')(async () => {
    events.push('queued');
  });
  const newPrincipal = chains.turnChain('fixture-new')(async () => {
    events.push('new');
  });
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(events).toEqual(['turn']);
    finishTurn();
    await running;
    await vi.waitFor(() => expect(events).toEqual(['turn', 'change']));
    finishChange();
    await Promise.all([failed, second, queued, newPrincipal, chains.idle()]);
    expect(events).toEqual(['turn', 'change', 'second change', 'queued', 'new']);
  } finally {
    finishTurn();
    finishChange();
  }
});

it('keeps the common chain running, including when first created during a directory change', async () => {
  const chains = createTurnChains('common');
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => (finish = resolve));
  const change = chains.exclusive(async () => {
    await gate;
  });
  try {
    let ran = false;
    const common = chains.turnChain('common')(async () => {
      ran = true;
    });
    await vi.waitFor(() => expect(ran).toBe(true));
    await common;
  } finally {
    finish();
    await change;
  }
});
