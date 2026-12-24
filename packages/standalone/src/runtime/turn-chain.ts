/** A serial chain for one principal's complete deliveries and host changes. */
export function createSerialTurnChain() {
  const queue: Array<{ work: () => Promise<void>; priority: boolean }> = [];
  const pending = new Set<Promise<unknown>>();
  let running = false;
  let holds = 0;
  let current: Promise<void> = Promise.resolve();
  let directoryCurrent: Promise<void> = Promise.resolve();
  let releaseDirectoryWait = () => {};
  const pump = () => {
    if (running || holds || !queue.length) return;
    running = true;
    const { work } = queue.shift()!;
    let release!: () => void;
    directoryCurrent = new Promise<void>((resolve) => {
      release = resolve;
    });
    releaseDirectoryWait = release;
    current = work().finally(() => {
      release();
      running = false;
      pump();
    });
  };
  const add = <T>(
    execute: () => Promise<T>,
    position: 'tail' | 'next' | 'afterCurrent'
  ): Promise<T> => {
    const result = new Promise<T>((resolve, reject) => {
      const work = async () => {
        try {
          resolve(await execute());
        } catch (error) {
          reject(error);
        }
      };
      const entry = { work, priority: position !== 'tail' };
      if (position === 'next') queue.unshift(entry);
      else if (position === 'afterCurrent') {
        const firstTurn = queue.findIndex((item) => !item.priority);
        queue.splice(firstTurn === -1 ? queue.length : firstTurn, 0, entry);
      } else queue.push(entry);
      pump();
    });
    pending.add(result);
    void result.then(
      () => pending.delete(result),
      () => pending.delete(result)
    );
    return result;
  };
  return Object.assign(<T>(execute: () => Promise<T>) => add(execute, 'tail'), {
    // P9 settlement jobs take the next member slot once the confirming turn releases its hold.
    next: <T>(execute: () => Promise<T>) => add(execute, 'next'),
    // Host changes retain arrival order but run before native turns waiting for this principal.
    afterCurrent: <T>(execute: () => Promise<T>) => add(execute, 'afterCurrent'),
    isBusy: () => running || holds > 0 || queue.length > 0,
    current: () => current,
    directoryCurrent: () => directoryCurrent,
    // A host job whose native writers are retired can keep its principal reservation while
    // letting unrelated member directory work pass its upload/delivery wait.
    releaseDirectoryWait: () => releaseDirectoryWait(),
    idle: async () => {
      while (pending.size) await Promise.allSettled([...pending]);
    },
    hold: () => {
      holds++;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds--;
        pump();
      };
    },
  });
}

export type SerialTurnChain = ReturnType<typeof createSerialTurnChain>;

/** Each person's turn chain, and the lane that changes member directories between their turns. */
export function createTurnChains(commonPrincipalId: string) {
  // Keep the chain when a person is retired and served again: its cancelled waiters and host jobs
  // must finish before the replacement session accepts a turn for the same person.
  const chains = new Map<string, SerialTurnChain>();
  const directoryChanges = createSerialTurnChain();
  const releases = new Map<string, () => void>();
  let exclusiveCount = 0;
  return {
    turnChain: (id: string): SerialTurnChain => {
      let chain = chains.get(id);
      if (!chain) {
        chains.set(id, (chain = createSerialTurnChain()));
        if (exclusiveCount && id !== commonPrincipalId) releases.set(id, chain.hold());
      }
      return chain;
    },
    // Enrollment and serving create new member paths; suspend/offboard set paths aside in
    // .retired- archives; resume sets residual paths aside before creating a fresh environment.
    // Hold member chains and drain their current work, including newly seen members. The common
    // session denies both member roots wholesale, so it keeps running through these changes.
    exclusive: <T>(execute: () => Promise<T>): Promise<T> => {
      const members = [...chains].filter(([id]) => id !== commonPrincipalId);
      if (exclusiveCount++ === 0) for (const [id, chain] of members) releases.set(id, chain.hold());
      const current = members.map(([, chain]) => chain.directoryCurrent());
      return directoryChanges(async () => {
        try {
          await Promise.all(current);
          return await execute();
        } finally {
          if (--exclusiveCount === 0) {
            const held = [...releases.values()];
            releases.clear();
            held.forEach((release) => release());
          }
        }
      });
    },
    idle: async (): Promise<void> => {
      await Promise.all([
        directoryChanges.idle(),
        ...[...chains.values()].map((chain) => chain.idle()),
      ]);
    },
  };
}
