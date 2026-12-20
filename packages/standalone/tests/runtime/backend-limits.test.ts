import { expect, it } from 'vitest';
import {
  backendLimits,
  recordBackendLimits,
  watchBackendLimits,
} from '../../src/runtime/backend-limits.js';

it('tells each watcher about a reported limit until it stops watching', () => {
  const heard: number[] = [];
  const stop = watchBackendLimits((limits) => heard.push(limits.windows[0]!.usedPercent));
  const report = (usedPercent: number) =>
    recordBackendLimits({
      backend: 'codex',
      bucket: 'fixture-bucket',
      windows: [{ window: '7d', usedPercent, resetsAt: 1 }],
      observedAt: 1,
    });
  report(81);
  stop();
  report(90);
  expect(heard).toEqual([81]);
  expect(
    backendLimits().find((limits) => limits.bucket === 'fixture-bucket')?.windows[0]
  ).toMatchObject({
    usedPercent: 90,
  });
});
