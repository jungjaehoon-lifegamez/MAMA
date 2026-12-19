import { afterEach, expect, it, vi } from 'vitest';
import { runWithProgress } from '../../src/runtime/telegram-progress.js';
import type { NativeTurnResult } from '../../src/runtime/native-session.js';
afterEach(() => {
  vi.useRealTimers();
});
const result = {} as NativeTurnResult;
it('coalesces safe public updates, reports tool errors, and stops heartbeats', async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const observe = vi.fn();
  await runWithProgress(
    { streamCallbacks: { onCommentary: observe } },
    async (text) => {
      log.push(text);
    },
    async (r) => {
      const events = r.streamCallbacks!;
      events.onCommentary?.('확인 중 /tmp/fixture-secret');
      events.onToolUse?.('memory.search', { query: 'secret' });
      await vi.advanceTimersByTimeAsync(3100);
      expect(log).toHaveLength(1);
      expect(observe).toHaveBeenCalledOnce();
      expect(log[0]).toContain('확인 중');
      expect(log[0]).toContain('기억 검색');
      expect(log[0]).not.toContain('secret');
      events.onToolComplete?.('memory.search', 'a', true);
      await vi.advanceTimersByTimeAsync(3000);
      expect(log[1]).toContain('오류');
      await vi.advanceTimersByTimeAsync(15000);
      expect(log[2]).toContain('00:21');
      return result;
    }
  );
  await vi.advanceTimersByTimeAsync(30000);
  expect(log).toHaveLength(3);
});
it('skips short turns and tolerates a failed edit during interruption', async () => {
  vi.useFakeTimers();
  const send = vi.fn().mockRejectedValue(new Error('edit'));
  await runWithProgress({}, send, async () => result);
  expect(send).not.toHaveBeenCalled();
  await expect(
    runWithProgress({}, send, async () => {
      await vi.advanceTimersByTimeAsync(3200);
      throw new Error('stopped');
    })
  ).rejects.toThrow('stopped');
  expect(send).toHaveBeenLastCalledWith(expect.stringContaining('작업 중단'));
  expect(vi.getTimerCount()).toBe(0);
});
