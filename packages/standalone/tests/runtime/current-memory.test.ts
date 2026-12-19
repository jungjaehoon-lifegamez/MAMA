import { describe, expect, it, vi } from 'vitest';
import type { ActionContext, ActionRegistration, DatabaseInstance } from '@jungjaehoon/mama-core';
import { currentMemoryReads, VIEWER_HISTORY_READ } from '../../src/runtime/current-memory.js';

const db = {
  prepare: () => ({ get: () => ({ hidden: 1 }), all: () => [] }),
} as unknown as DatabaseInstance;

function graph() {
  const exec = vi.fn(async (input: unknown) => ({
    input,
    nodes: [{ kind: 'memory', id: 'mem_old' }],
    edges: [],
  }));
  const registration = {
    contract: { name: 'graph.query', summary: 'Graph.', examples: [] },
    exec,
  } as unknown as ActionRegistration;
  return { exec, wrapped: currentMemoryReads(db, registration) };
}

describe('current memory reads', () => {
  it('limits agent reads to current history', async () => {
    const { exec, wrapped } = graph();
    const context = { access: {} } as ActionContext;
    await wrapped.exec({ history: 'all' }, context);
    expect(exec).toHaveBeenCalledWith({ history: 'current' }, context);
  });

  it('passes the Viewer history read through unchanged', async () => {
    const { exec, wrapped } = graph();
    const context = { access: {}, [VIEWER_HISTORY_READ]: true } as ActionContext;
    const result = await wrapped.exec({ history: 'all' }, context);
    expect(exec).toHaveBeenCalledWith({ history: 'all' }, context);
    expect(result).toMatchObject({ nodes: [{ kind: 'memory', id: 'mem_old' }] });
  });
});
