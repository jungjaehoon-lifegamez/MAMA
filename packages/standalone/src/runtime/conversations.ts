/**
 * The registry of conversations. It opens one by its target and owns serving and retiring a
 * person, reset, stop, each person's turn chain and the exclusive directory lane.
 *
 * An action-socket call names only its person. This is the one place that knows which of that
 * person's conversations is running, and so what the call may do.
 */
import { existsSync } from 'node:fs';
import {
  StimulusQuarantine,
  type NativeSessionHandle,
  type RuntimeHandle,
  type RuntimePrincipal,
  type StimulusDelivery,
} from '@jungjaehoon/mama-core/runtime/runtime';
import { getSessionPool } from '@jungjaehoon/mama-core/runtime/session-pool';
import type { ConversationTarget } from '../gateways/turn-contract.js';
import type { Conversation } from './conversation.js';
import {
  conversationKey,
  inputTarget,
  OWNER_PROBE_SESSION_KEY,
  sessionRun,
} from './conversation-key.js';
import type { NativeSessionRequest } from './native-session.js';
import { createTurnChains } from './turn-chain.js';

const BACKEND_PROBE_PROMPT =
  'This is a setup check of the model connection, not a request. Reply with the single word OK and use no tools.';
const COMMON: ConversationTarget = { kind: 'common' };

export interface ConversationsOptions {
  commonPrincipalId: string;
  roomChannels: readonly string[];
  /** The token file a person's calls present. */
  credentialPath(principalId: string): string;
  /** Where a room's conversation is kept between runs of this process. */
  roomPath(principalId: string, room: string): string;
  /** An input of this person is about to run or running. */
  hasWaitingInput(principalId: string): boolean;
}

/** What conversations are built from and stop for; the action surface has to exist first. */
export interface ConversationParts {
  /** Build a conversation; an unknown or inactive person is refused here. */
  create(target: ConversationTarget): Conversation;
  /** An erasure has this person's records: nothing of theirs runs or is served meanwhile. */
  isBlocked(principalId: string): boolean;
  /** Login-wide hooks (a refusal pauses everyone) and reports for people not served. */
  reports: Pick<StimulusDelivery, 'onUncertain' | 'onDead' | 'onRefused' | 'onRefusalCleared'>;
}

interface Person {
  /** The common conversation, or a person's DM. */
  own: Conversation;
  rooms: Map<string, Conversation>;
  running?: Conversation;
}

export type Conversations = ReturnType<typeof createConversations>;

export function createConversations(options: ConversationsOptions) {
  const { commonPrincipalId } = options;
  const people = new Map<string, Person>();
  const chains = createTurnChains(commonPrincipalId);
  let state: 'open' | 'stopping' | 'stopped' = 'open';
  let built: ConversationParts | undefined;
  let started: RuntimeHandle | undefined;

  const parts = (): ConversationParts => {
    if (!built) throw new Error('The conversations have not been prepared');
    return built;
  };
  const runtime = (): RuntimeHandle => {
    if (!started) throw new Error('The runtime has not started');
    return started;
  };
  const personOf = (target: ConversationTarget): string =>
    target.kind === 'common' ? commonPrincipalId : target.principalId;

  const served = (id: string): Person => {
    const person = people.get(id);
    if (!person) throw new Error(`Principal session is not served: ${id}`);
    return person;
  };
  /** The conversation of a served person; a room opens at its first use. */
  const open = (target: ConversationTarget): Conversation => {
    const person = served(personOf(target));
    if (target.kind === 'common' || target.room === undefined) return person.own;
    const existing = person.rooms.get(target.room);
    if (existing) return existing;
    if (!options.roomChannels.includes(target.room))
      throw new Error('Room channel is not configured');
    const room = parts().create(target);
    person.rooms.set(target.room, room);
    return room;
  };
  const running = (id: string): Conversation => {
    const person = served(id);
    return person.running ?? person.own;
  };

  const stopAll = async (stopped: Iterable<Person>): Promise<void> => {
    const results = await Promise.allSettled(
      [...stopped].flatMap((person) => [...person.rooms.values(), person.own]).map((c) => c.stop())
    );
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failures.length)
      throw new AggregateError(
        failures.map((r) => r.reason),
        'Conversation shutdown failed'
      );
  };
  /** A person's own conversation is reset with the rooms open beside it. */
  const reset = async (key: string): Promise<void> => {
    const { target } = sessionRun(key);
    const conversation = open(target);
    if (key === conversation.sessionKey && !(target.kind === 'member' && target.room))
      for (const room of served(personOf(target)).rooms.values())
        await room.resetSession(room.sessionKey);
    await conversation.resetSession(key);
  };

  const native = {
    runTurn: async (
      content: Parameters<Conversation['runTurn']>[0],
      request?: NativeSessionRequest
    ) => {
      // The key is set by the delivery from the claimed mailbox row, never by model input.
      if (request?.sessionKey === undefined) throw new Error('A turn names its conversation');
      const { target } = sessionRun(request.sessionKey);
      if (state !== 'open') throw new Error('Runtime is stopping');
      if (parts().isBlocked(personOf(target)))
        throw new StimulusQuarantine('Queued input cancelled by host: member_erase');
      const person = served(personOf(target));
      const conversation = open(target);
      person.running = conversation;
      try {
        return await conversation.runTurn(content, request);
      } finally {
        person.running = undefined;
      }
    },
    steer: (content, receipt, key) => open(sessionRun(key).target).steer(content, receipt, key),
    resetSession: reset,
    interrupt: async (key) => {
      const { target } = sessionRun(key);
      const person = served(personOf(target));
      // A room that has not opened in this process runs no turn.
      const conversation =
        target.kind === 'member' && target.room !== undefined
          ? person.rooms.get(target.room)
          : person.own;
      return conversation ? conversation.interrupt(key) : false;
    },
    stop: () => stopAll(people.values()),
  } satisfies NativeSessionHandle;

  const deliveryOf = (row: Parameters<StimulusDelivery['deliver']>[0]) =>
    open(inputTarget(row, commonPrincipalId)).delivery;
  // Core parks a row whose person is no longer served; its report must not need a session.
  const reportsOf = (row: Parameters<StimulusDelivery['deliver']>[0]) =>
    people.has(row.principalId) ? deliveryOf(row) : parts().reports;
  const delivery: StimulusDelivery = {
    prefer: ['owner_message'],
    deliver: (row, context) => deliveryOf(row).deliver(row, context),
    reconcile: (row) => deliveryOf(row).reconcile!(row),
    onUncertain: (row, reason) => reportsOf(row).onUncertain?.(row, reason),
    onDead: (row, reason) => reportsOf(row).onDead?.(row, reason),
    onRefused: (row, refusal) => parts().reports.onRefused?.(row, refusal),
    onRefusalCleared: (refusal) => parts().reports.onRefusalCleared?.(refusal),
  };

  const register = (id: string): RuntimePrincipal => ({
    access: served(id).own.access(),
    credentialPath: options.credentialPath(id),
  });
  const prepare = (target: ConversationTarget): void => {
    people.set(personOf(target), { own: parts().create(target), rooms: new Map() });
  };
  /** Serve a person's conversations now. Only the directory lane, or a host job in it, may. */
  const serve = (id: string): void => {
    if (state === 'stopped') throw new Error('Cannot serve a member after runtime stop');
    // A failed reset or stop leaves the session in place with its socket already unserved.
    const prepared = people.has(id);
    if (prepared && runtime().servesPrincipal(id)) return;
    if (!prepared) prepare({ kind: 'member', principalId: id });
    try {
      runtime().servePrincipal(register(id));
    } catch (error) {
      if (!prepared) {
        // Unregister, so a later serve can try again in this process.
        const person = served(id);
        people.delete(id);
        void stopAll([person]);
      }
      throw error;
    }
  };

  return {
    native,
    delivery,
    turnChain: chains.turnChain,
    exclusive: chains.exclusive,
    open,
    running,
    runtime,
    isStopping: () => state !== 'open',
    isStopped: () => state === 'stopped',
    /** Prepare the common conversation and these people, for the runtime to start with. */
    prepareAll: (from: ConversationParts, memberIds: readonly string[]): RuntimePrincipal[] => {
      built = from;
      prepare(COMMON);
      for (const principalId of memberIds) prepare({ kind: 'member', principalId });
      return [...people.keys()].map(register);
    },
    attach: (handle: RuntimeHandle): void => {
      started = handle;
    },
    isServed: (id: string) => people.has(id),
    /** Retired by an erasure, which serves the person again when it ends. */
    isRetired: (id: string) => parts().isBlocked(id) && !runtime().servesPrincipal(id),
    serve,
    /** Serve an active person through the directory lane; one served already needs none. */
    serveOnLane: async (id: string): Promise<void> => {
      const open = () => {
        if (state !== 'open') throw new Error('Cannot serve a member after runtime stop');
        return parts().isBlocked(id) || runtime().servesPrincipal(id);
      };
      if (open()) return;
      await chains.exclusive(async () => {
        if (!open()) serve(id);
      });
    },
    /** End a person's sessions. Reset first: stopping keeps the pool entry, and serving again
     * must not reopen the retired context. */
    retire: async (id: string): Promise<void> => {
      if (id === commonPrincipalId) throw new Error('The common conversation is never retired');
      runtime().unservePrincipal(id);
      const person = people.get(id);
      if (person) {
        await reset(person.own.sessionKey);
        await stopAll([person]);
      }
      people.delete(id);
    },
    resetPerson: (id: string): Promise<void> => reset(served(id).own.sessionKey),
    turnRunning: (target: ConversationTarget): boolean =>
      getSessionPool().peekSession(conversationKey(target)).busy,
    startOver: async (target: ConversationTarget): Promise<'started_over' | 'busy'> => {
      const id = personOf(target);
      // An input this person sent before /new would otherwise run in the new conversation,
      // and the next message would carry it on.
      const chain = chains.turnChain(id);
      if (chain.isBusy() || options.hasWaitingInput(id)) return 'busy';
      // On the person's chain no turn of theirs starts while the session is reset. A member's
      // conversations share that chain, so their DM reset reaches the rooms it resets as well.
      return chain.afterCurrent(async () => {
        if (options.hasWaitingInput(id)) return 'busy';
        // A room kept on disk from before a restart (a Codex thread) would resume its old
        // context, so it opens here and starts over with the DM.
        if (target.kind === 'member' && target.room === undefined)
          for (const room of options.roomChannels)
            if (existsSync(options.roomPath(id, room))) open({ ...target, room });
        await reset(conversationKey(target));
        return 'started_over';
      });
    },
    stopTurn: async (target: ConversationTarget): Promise<'stopped' | 'starting' | 'idle'> => {
      if (state !== 'open') throw new Error('Cannot stop a turn after runtime stop');
      // A member not served in this process runs no turn.
      if (!runtime().servesPrincipal(personOf(target))) return 'idle';
      const key = conversationKey(target);
      if (await native.interrupt(key)) return 'stopped';
      // The session is taken while its backend has no request open: the turn is starting or
      // finishing, so stopping it now would stop nothing.
      return getSessionPool().peekSession(key).busy ? 'starting' : 'idle';
    },
    probeBackend: async (): Promise<{ modelRunId: string | null; ms: number }> => {
      const refuseStopping = () => {
        if (state !== 'open') throw new Error('Cannot probe the backend after runtime stop');
      };
      refuseStopping();
      const common = open(COMMON);
      // Turns of one workspace run one at a time (the web-fetch mode file relies on it), and a
      // drain waits for this chain. The check goes next, as /new does, not behind queued work.
      return chains.turnChain(commonPrincipalId).afterCurrent(async () => {
        // A stop that began while the probe waited for its slot starts no new turn.
        refuseStopping();
        const began = Date.now();
        let modelRunId: string | null = null;
        let turnError: unknown;
        try {
          const result = await common.runTurn([{ type: 'text', text: BACKEND_PROBE_PROMPT }], {
            sessionKey: OWNER_PROBE_SESSION_KEY,
            onModelRunStarted: (id: string) => {
              modelRunId = id;
            },
          } as NativeSessionRequest);
          // An answer is what shows the model replied; an empty one proves nothing.
          if (!result.response.trim())
            throw new Error('The backend finished the turn without an answer');
        } catch (error) {
          turnError = error;
        }
        try {
          await common.resetSession(OWNER_PROBE_SESSION_KEY);
        } catch (error) {
          // The turn's own failure says more than the reset that followed it.
          throw turnError ?? error;
        }
        if (turnError !== undefined) throw turnError;
        return { modelRunId, ms: Date.now() - began };
      });
    },
    beginStop: () => {
      if (state === 'open') state = 'stopping';
    },
    idle: chains.idle,
    close: () => {
      state = 'stopped';
    },
  };
}
