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
  appDataDir?: string;
  geminiDir?: string;
  env: NodeJS.ProcessEnv;
  requestTimeoutMs: number;
  onUpdate(params: ObjectValue): void;
  choosePermission(params: ObjectValue): string | undefined;
}

export function connectAntigravityAcp(options: AntigravityAcpOptions) {
  const child = spawn(
    options.command,
    [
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
    { resolve(value: unknown): void; reject(error: Error): void }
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
        } else if (msg.method === 'session/update' && object(msg.params))
          options.onUpdate(msg.params);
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
      try {
        return await new Promise((resolve, reject) => {
          pending.set(id, { resolve, reject });
          timer = setTimeout(
            () => reject(new Error('ACP timeout: ' + method)),
            options.requestTimeoutMs
          );
          send({ id, method, params });
        });
      } finally {
        clearTimeout(timer);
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
