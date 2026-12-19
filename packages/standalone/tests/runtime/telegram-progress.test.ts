import { afterEach, expect, it, vi } from 'vitest';
import { progressText, runWithProgress } from '../../src/runtime/telegram-progress.js';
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
      events.onCommentary?.('checking /tmp/fixture-secret');
      events.onToolUse?.('memory.search', { query: 'secret' });
      await vi.advanceTimersByTimeAsync(3100);
      expect(log).toHaveLength(1);
      expect(observe).toHaveBeenCalledOnce();
      expect(log[0]).toContain('checking [file]');
      expect(log[0]).toContain('Memory search');
      expect(log[0]).not.toContain('secret');
      events.onToolComplete?.('memory.search', 'a', true);
      await vi.advanceTimersByTimeAsync(3000);
      expect(log[1]).toContain('error');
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
  expect(send).toHaveBeenLastCalledWith(expect.stringContaining('Stopped'));
  expect(vi.getTimerCount()).toBe(0);
});

it('speaks the owner text over the defaults, merging tool labels by name', async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const words = progressText({
    working: 'Busy',
    tools: { 'memory.search': 'Looking back' },
  });
  expect(words.tools['drive.read']).toBe('Drive read');
  await runWithProgress(
    {},
    async (text) => {
      log.push(text);
    },
    async (r) => {
      r.streamCallbacks!.onToolUse?.('memory.search', {});
      await vi.advanceTimersByTimeAsync(3100);
      return result;
    },
    words
  );
  expect(log[0]).toContain('Busy');
  expect(log[0]).toContain('Looking back');
});
