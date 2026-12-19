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

  it('answers as an unknown memory when the record is replaced during the scoped read', async () => {
    let replaced = false;
    const changing = {
      prepare: () => ({ get: () => (replaced ? { hidden: 1 } : undefined), all: () => [] }),
    } as unknown as DatabaseInstance;
    const exec = vi.fn(async () => {
      replaced = true;
      return {
        memoryId: ' mem_live ',
        status: 'resolved',
        events: [{ connector: 'chat', excerpt: 'source' }],
      };
    });
    const wrapped = currentMemoryReads(changing, {
      contract: { name: 'memory.read:provenance', summary: 'Provenance.' },
      exec,
    } as unknown as ActionRegistration);
    const result = await wrapped.exec({ memory_id: ' mem_live ' }, { access: {} } as ActionContext);
    expect(exec).toHaveBeenCalledOnce();
    expect(result).toEqual({
      memoryId: ' mem_live ',
      status: 'unresolved',
      modelRunId: null,
      contextPacketId: null,
      events: [],
      unresolved: [],
      supports: [],
      memoryStatus: null,
      retired: false,
      reason: 'unknown_memory',
    });
  });
});
