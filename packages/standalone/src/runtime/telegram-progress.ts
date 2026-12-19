import type { NativeSession, NativeSessionRequest, NativeTurnResult } from './native-session.js';

export type ProgressSink = (sourceRef: string, principal: string, text: string) => Promise<void>;

const labels: Record<string, string> = {
  'memory.search': '기억 검색',
  'memory.read:record': '기억 조회',
  'drive.download': '자료 다운로드',
  'drive.read': '드라이브 확인',
  'deliver.telegram.file': '파일 전달',
  'source.search': '자료 검색',
  'skill.read': '작업 지침 확인',
  commandExecution: '로컬 작업',
  fileChange: '파일 변경',
  webSearch: '웹 검색',
};
function label(name: string) {
  return Object.hasOwn(labels, name) ? labels[name] : '도구 실행';
}
function visible(text: string) {
  return text
    .replace(/^\s*\|\|[\s\S]*?\|\|/, '')
    .replace(/^\s*\|\|[\s\S]*/, '')
    .replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g, '[코드]')
    .replace(/(?:[A-Za-z]:[\\/]|\/(?:Users|home|private|tmp|var)\/)[^\s\x60]+/g, '[파일]')
    .replace(/\x60[^\x60\n]*(?:\x60|$)/g, '[코드]')
    .trim()
    .slice(0, 1200);
}
export async function runWithProgress(
  request: NativeSessionRequest,
  send: (text: string) => Promise<void>,
  run: (r: NativeSessionRequest) => ReturnType<NativeSession['runTurn']>
): Promise<NativeTurnResult> {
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
    const lines = [(state || '🟢 작업 중') + '  ·  ' + clock];
    if (done || failed)
      lines.push(
        '도구 호출 ' + (done + failed) + '회' + (failed ? '  ·  오류 ' + failed + '회' : '')
      );
    lines.push(...recent);
    if (!state)
      lines.push(
        active
          ? '🔄 ' + active.title + (pending.length > 1 ? ' 외 ' + (pending.length - 1) + '건' : '')
          : '⏳ 다음 응답 준비 중'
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
          comment = visible(text);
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
            (outcome === 'unknown' ? ' · 결과 미확인' : bad ? ' · 오류' : '');
          if (recent.at(-1) !== line) recent.push(line);
          if (recent.length > 3) recent.shift();
          notify();
        },
      },
    });
    if (result.stoppedBy || result.stopReason === 'max_tokens') draw('⏹ 작업 중단');
    return result;
  } catch (error) {
    draw('⚠️ 작업 중단 · 응답을 확인해 주세요');
    throw error;
  } finally {
    closed = true;
    clearInterval(timer);
  }
}
