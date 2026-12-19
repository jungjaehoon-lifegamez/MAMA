import type { NativeSession, NativeSessionRequest, NativeTurnResult } from './native-session.js';

export type ProgressSink = (sourceRef: string, principal: string, text: string) => Promise<void>;

/**
 * The words a progress message is made of. English defaults; the owner gives their own in
 * delivery.progress_text, as delivery.interrupted_notice. {n} is replaced with a count.
 */
export interface ProgressText {
  working: string;
  toolCalls: string;
  errors: string;
  more: string;
  preparing: string;
  error: string;
  unconfirmed: string;
  stopped: string;
  interrupted: string;
  tool: string;
  code: string;
  file: string;
  /** Tool or item names to labels; unknown tools read as `tool`. */
  tools: Record<string, string>;
}
export const DEFAULT_PROGRESS_TEXT: ProgressText = {
  working: 'Working',
  toolCalls: 'Tool calls {n}',
  errors: 'errors {n}',
  more: '+{n} more',
  preparing: 'Preparing the next step',
  error: 'error',
  unconfirmed: 'result unconfirmed',
  stopped: 'Stopped',
  interrupted: 'Stopped · please check the reply',
  tool: 'Running a tool',
  code: '[code]',
  file: '[file]',
  tools: {
    'memory.search': 'Memory search',
    'memory.read:record': 'Memory read',
    'drive.download': 'Drive download',
    'drive.read': 'Drive read',
    'deliver.telegram.file': 'File delivery',
    'source.search': 'Source search',
    'skill.read': 'Skill read',
    commandExecution: 'Local command',
    fileChange: 'File change',
    webSearch: 'Web search',
  },
};
/** Owner text over the defaults; tool labels merge by name. */
export function progressText(overrides?: Partial<ProgressText>): ProgressText {
  return {
    ...DEFAULT_PROGRESS_TEXT,
    ...overrides,
    tools: { ...DEFAULT_PROGRESS_TEXT.tools, ...overrides?.tools },
  };
}
const count = (template: string, n: number) => template.replace('{n}', String(n));
function visible(text: string, words: ProgressText) {
  return text
    .replace(/^\s*\|\|[\s\S]*?\|\|/, '')
    .replace(/^\s*\|\|[\s\S]*/, '')
    .replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g, words.code)
    .replace(/(?:[A-Za-z]:[\\/]|\/(?:Users|home|private|tmp|var)\/)[^\s\x60]+/g, words.file)
    .replace(/\x60[^\x60\n]*(?:\x60|$)/g, words.code)
    .trim()
    .slice(0, 1200);
}
export async function runWithProgress(
  request: NativeSessionRequest,
  send: (text: string) => Promise<void>,
  run: (r: NativeSessionRequest) => ReturnType<NativeSession['runTurn']>,
  words: ProgressText = DEFAULT_PROGRESS_TEXT
): Promise<NativeTurnResult> {
  const label = (name: string) =>
    Object.hasOwn(words.tools, name) ? words.tools[name] : words.tool;
  const start = Date.now();
  let last = start,
    closed = false,
    busy = false,
    comment = '',
    done = 0,
    failed = 0,
    changed = true;
  const recent: string[] = [];
  const pending: { name: string; title: string }[] = [];
  const prev = request.streamCallbacks;
  function draw(state?: string) {
    const now = Date.now();
    if (closed || (!state && busy) || (!state && now - last < (changed ? 3000 : 15000))) return;
    const seconds = Math.floor((now - start) / 1000);
    const clock = [Math.floor(seconds / 60), seconds % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':');
    const active = pending.at(-1);
    const lines = [(state || '🟢 ' + words.working) + '  ·  ' + clock];
    if (done || failed)
      lines.push(
        count(words.toolCalls, done + failed) +
          (failed ? '  ·  ' + count(words.errors, failed) : '')
      );
    lines.push(...recent);
    if (!state)
      lines.push(
        active
          ? '🔄 ' +
              active.title +
              (pending.length > 1 ? ' ' + count(words.more, pending.length - 1) : '')
          : '⏳ ' + words.preparing
      );
    if (comment) lines.push('', comment);
    last = now;
    changed = false;
    busy = true;
    void Promise.resolve()
      .then(() => send(lines.join('\n')))
      .catch(() => {})
      .finally(() => {
        busy = false;
      });
  }
  const timer = setInterval(() => draw(), 1000);
  timer.unref();
  const notify = () => {
    changed = true;
    draw();
  };
  try {
    const result = await run({
      ...request,
      streamCallbacks: {
        ...prev,
        onCommentary(text) {
          prev?.onCommentary?.(text);
          comment = visible(text, words);
          notify();
        },
        onToolUse(name, input) {
          prev?.onToolUse?.(name, input);
          pending.push({ name, title: label(name) });
          notify();
        },
        onToolComplete(name, id, error, outcome) {
          prev?.onToolComplete?.(name, id, error, outcome);
          const i = pending.findIndex((t) => t.name === name);
          const title = i === -1 ? label(name) : pending.splice(i, 1)[0].title;
          const bad = error || outcome === 'unknown';
          if (bad) failed++;
          else done++;
          const line =
            (bad ? '⚠️ ' : '✓ ') +
            title +
            (outcome === 'unknown' ? ' · ' + words.unconfirmed : bad ? ' · ' + words.error : '');
          if (recent.at(-1) !== line) recent.push(line);
          if (recent.length > 3) recent.shift();
          notify();
        },
      },
    });
    if (result.stoppedBy || result.stopReason === 'max_tokens') draw('⏹ ' + words.stopped);
    return result;
  } catch (error) {
    draw('⚠️ ' + words.interrupted);
    throw error;
  } finally {
    closed = true;
    clearInterval(timer);
  }
}
