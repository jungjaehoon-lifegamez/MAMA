// ACP transport for one official agy process. Session identity, tool grants and delivery
// receipts belong to the caller. A lost reply is never automatically retransmitted.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

type ObjectValue = Record<string, unknown>;
function object(value: unknown): value is ObjectValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface AntigravityAcpOptions {
  command: string;
  cwd: string;
  agent?: string;
  settingsPath?: string;
  appDataDir?: string;
  geminiDir?: string;
  env: NodeJS.ProcessEnv;
  /** Idle timeout for a prompt, response timeout for other RPCs. Zero disables it. */
  requestTimeoutMs: number;
  /** Independent wall-clock limit for session/prompt. */
  requestMaxMs?: number;
  onUpdate(params: ObjectValue): void;
  choosePermission(params: ObjectValue): string | undefined;
}

export function connectAntigravityAcp(options: AntigravityAcpOptions) {
  const child = spawn(
    options.command,
    [
      ...(options.settingsPath ? ['--settings', options.settingsPath] : []),
      'acp',
      '--sandbox',
      '--disable-telemetry',
      '--include-default-customizations=false',
      ...(options.agent ? ['--agent', options.agent] : []),
      ...(options.appDataDir ? ['--app-data-dir', options.appDataDir] : []),
      ...(options.geminiDir ? ['--gemini-dir', options.geminiDir] : []),
    ],
    {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'inherit'],
    }
  );
  const pending = new Map<
    string | number,
    {
      resolve(value: unknown): void;
      reject(error: Error): void;
      promptSession?: string;
      idleTimer?: NodeJS.Timeout;
    }
  >();
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  let sequence = 0;
  let failure: Error | undefined;

  function fail(error: Error) {
    failure ??= error;
    for (const entry of pending.values()) entry.reject(failure);
    pending.clear();
  }

  function send(message: ObjectValue) {
    if (failure) throw failure;
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }

  function observeActivity(sessionId: unknown) {
    if (typeof sessionId !== 'string') return;
    for (const entry of pending.values()) {
      if (entry.promptSession === sessionId) entry.idleTimer?.refresh();
    }
  }

  child.once('error', fail);
  child.stdin.on('error', fail);
  child.once('close', (code) => fail(new Error('Antigravity ACP closed, exit ' + code)));
  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const msg: unknown = JSON.parse(line);
      if (!object(msg) || msg.jsonrpc !== '2.0') throw new Error('Invalid Antigravity ACP message');
      if (typeof msg.method === 'string') {
        if (msg.id !== undefined) {
          if (msg.method === 'session/request_permission' && object(msg.params)) {
            observeActivity(msg.params.sessionId);
            const id = options.choosePermission(msg.params);
            send({
              id: msg.id,
              result: {
                outcome:
                  id === undefined
                    ? { outcome: 'cancelled' }
                    : { outcome: 'selected', optionId: id },
              },
            });
          } else
            send({ id: msg.id, error: { code: -32601, message: 'Unsupported client method' } });
        } else if (msg.method === 'session/update' && object(msg.params)) {
          observeActivity(msg.params.sessionId);
          options.onUpdate(msg.params);
        }
      } else if (typeof msg.id === 'number' || typeof msg.id === 'string') {
        const entry = pending.get(msg.id);
        if (object(msg.error)) entry?.reject(new Error(String(msg.error.message)));
        else if ('result' in msg) entry?.resolve(msg.result);
        else throw new Error('Invalid Antigravity ACP response');
      }
    } catch (error) {
      fail(error instanceof Error ? error : new Error(String(error)));
      child.kill();
    }
  });

  return {
    async request(method: string, params: ObjectValue, inputId?: string): Promise<unknown> {
      const id = inputId ?? ++sequence;
      if (pending.has(id)) throw new Error('ACP request id is already in use');
      let timer: NodeJS.Timeout | undefined;
      let maxTimer: NodeJS.Timeout | undefined;
      try {
        return await new Promise((resolve, reject) => {
          const promptSession =
            method === 'session/prompt' && typeof params.sessionId === 'string'
              ? params.sessionId
              : undefined;
          if (options.requestTimeoutMs > 0) {
            timer = setTimeout(
              () => reject(new Error('ACP timeout: ' + method)),
              options.requestTimeoutMs
            );
          }
          if (promptSession && options.requestMaxMs && options.requestMaxMs > 0) {
            maxTimer = setTimeout(
              () => reject(new Error('ACP turn exceeded ' + options.requestMaxMs + ' ms')),
              options.requestMaxMs
            );
          }
          pending.set(id, { resolve, reject, promptSession, idleTimer: timer });
          send({ id, method, params });
        });
      } finally {
        clearTimeout(timer);
        clearTimeout(maxTimer);
        pending.delete(id);
      }
    },
    cancel(sessionId: string) {
      send({ method: 'session/cancel', params: { sessionId } });
    },
    async stop() {
      child.kill();
      const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
      try {
        await closed;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
