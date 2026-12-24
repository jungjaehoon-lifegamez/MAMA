import type {
  IModelRunner,
  PromptCallbacks,
  PromptOptions,
} from '@jungjaehoon/mama-core/runtime/drivers/types';

export interface FixtureTurn {
  /** The prompt as the backend reads it. */
  text: string;
  /** Which of the fixture's accepted turns this is, from 1. */
  index: number;
  sessionId: string;
  callbacks?: PromptCallbacks;
  options?: PromptOptions;
}

let accepted = 0;

/** A backend process that accepts each input and answers in-process. */
export function fixtureModel(
  backend: 'codex' | 'claude',
  answer: (turn: FixtureTurn) => string | Promise<string> = () => 'fixture answer',
  overrides: Partial<IModelRunner> = {}
): IModelRunner {
  const known = new Set<string>();
  return {
    backendType: backend,
    reportsModelRuns: true,
    supportsNativeSubagents: true,
    prompt: async (content, callbacks, options) => {
      const sessionId = 'fixture-session';
      const index = ++accepted;
      const inputId = options?.nativeInputId ?? 'fixture-input';
      const key = options?.sessionKey ?? '';
      const prepared = await options?.preparePrompt?.({
        sessionId,
        isNewSession: !known.has(key),
      });
      known.add(key);
      callbacks?.onInputDispatch?.({ backend, sessionId, inputId });
      callbacks?.onAccepted?.(
        backend === 'codex'
          ? { backend, sessionId, turnId: `fixture-turn-${index}` }
          : { backend, sessionId, inputId }
      );
      const text = prepared ?? content;
      return {
        response: await answer({ text, index, sessionId, callbacks, options }),
        session_id: sessionId,
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    },
    resetSession: async (_id, key) => {
      if (key === undefined) known.clear();
      else known.delete(key);
    },
    setSessionId: () => {},
    setSystemPrompt: () => {},
    isHealthy: () => true,
    getMetrics: () => ({ requestCount: 0, failureCount: 0, avgLatencyMs: 0, lastRequestAt: null }),
    stop: async () => {},
    ...overrides,
  };
}
