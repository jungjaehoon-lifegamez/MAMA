import type { BackendLimits } from '@jungjaehoon/mama-core/runtime/backend-limits';

/**
 * The latest usage limit each backend's CLI reported in this daemon. A limit belongs to the
 * login, which every session shares, so one value per backend (and Codex bucket) is kept, in memory: it is
 * reported again on the next turn.
 */
const latest = new Map<string, BackendLimits>();

const listeners = new Set<(limits: BackendLimits) => void>();

export function recordBackendLimits(limits: BackendLimits): void {
  latest.set(`${limits.backend}:${limits.bucket ?? ''}`, limits);
  for (const listener of listeners) {
    try {
      listener(limits);
    } catch (error) {
      console.error('[backend-limits] listener failed', error);
    }
  }
}

/** Hear each limit as it is reported; returns the function that stops listening. */
export function watchBackendLimits(listener: (limits: BackendLimits) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function backendLimits(): BackendLimits[] {
  return [...latest.values()];
}
