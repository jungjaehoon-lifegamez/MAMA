/** How a person's messages enter their conversations, a DM or a room alike. */
import { copyFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { JudgmentAccess, PrincipalRepository } from '@jungjaehoon/mama-core';
import type { JsonValue } from '@jungjaehoon/mama-core/knowledge';
import type { MailboxRow } from '@jungjaehoon/mama-core/runtime/mailbox';
import type { OwnerAttachment } from '../gateways/telegram-attachments.js';
import type {
  ConversationTarget,
  OwnerMessageInput,
  TurnIntake,
} from '../gateways/turn-contract.js';
import type { ChatSources } from '../storage/chat-sources.js';
import type { CoreDatabase } from './core-db.js';
import { inputTarget } from './conversation-key.js';
import type { Conversations } from './conversations.js';
import { createStimulusIntake, type StimulusIntake } from './stimulus-delivery.js';

type MemberTarget = ConversationTarget & { kind: 'member' };
/** `deferIncoming` is set while an erasure has the person retired. */
export type MemberIntake = StimulusIntake & Pick<TurnIntake, 'deferIncoming'>;

interface DeferredPayload {
  text?: string;
  input?: OwnerMessageInput['payload'];
  senderPrincipalId?: string;
  deferredMemberMessage?: boolean;
}

export function createConversationIntake(ports: {
  conversations: Conversations;
  adapter: CoreDatabase['adapter'];
  principals: PrincipalRepository;
  commonPrincipalId: string;
  roomChannels: readonly string[];
  access(target: ConversationTarget): JudgmentAccess;
  chat(target: ConversationTarget): ChatSources;
  prepareDeferredInput?(id: string, input: OwnerMessageInput): Promise<OwnerMessageInput>;
}) {
  const { conversations } = ports;

  /**
   * A room intake made while its person was retired stays a room intake after the erasure ends:
   * its message runs in the room and is kept in the room's common archive.
   */
  const intake = (target: MemberTarget): MemberIntake => {
    const { principalId, room } = target;
    const runtime = conversations.runtime();
    const archive = ports.chat(target);
    const direct = createStimulusIntake(
      runtime,
      principalId,
      {
        saveOwnerMessage: (input) => {
          ports.access(target);
          if (!runtime.servesPrincipal(principalId))
            throw new Error(`Member session is not served: ${principalId}`);
          return archive.saveOwnerMessage(input);
        },
        saveReply: (input) => archive.saveReply(input),
        hasOwnerMessage: (ref) => archive.hasOwnerMessage(ref),
      },
      room
    );
    return {
      ...direct,
      deferIncoming: () => conversations.isRetired(principalId),
      acceptOwnerMessage: (input) => {
        if (conversations.isStopping()) throw new Error('Runtime is stopping');
        if (!conversations.isRetired(principalId)) return direct.acceptOwnerMessage(input);
        ports.access(target);
        // New work received after retirement is durable, but creates no personal projection
        // while an idempotent erasure is finishing its already exported snapshot.
        const rowId = runtime.mailbox!.enqueue({
          id: input.id,
          kind: 'owner_message',
          principalId,
          channelKey: input.channelKey,
          occurredAt: input.occurredAt,
          refs: [{ refId: input.id, observationRef: null }],
          replyTo: input.replyTo,
          payload: {
            text: input.text,
            deferredMemberMessage: true,
            // A room message waits with its room, so it runs in that room session.
            ...(room === undefined ? {} : { roomChannel: room }),
            ...(input.payload === undefined ? {} : { input: input.payload }),
            ...(input.senderPrincipalId === undefined
              ? {}
              : { senderPrincipalId: input.senderPrincipalId }),
          },
        });
        return {
          inputId: rowId === null ? null : String(rowId),
          state: rowId === null ? 'duplicate' : 'accepted',
        };
      },
    };
  };

  /** Keep a message that waited out an erasure in its conversation's archive, then let it run. */
  const prepareDeferred = async (row: MailboxRow): Promise<void> => {
    const payload = row.payload as DeferredPayload | undefined;
    if (row.kind !== 'owner_message' || !payload?.deferredMemberMessage) return;
    const runtime = conversations.runtime();
    await conversations.serveOnLane(row.principalId);
    // A room message belongs to its room session's common archive, never to the person's own
    // records.
    const target = inputTarget(row, ports.commonPrincipalId);
    const inRoom = target.kind === 'member' && target.room !== undefined;
    const existing = ports.adapter
      .prepare(
        "SELECT current_observation_id, metadata_json FROM connector_event_index WHERE source_connector='chat' AND source_id=? AND memory_scope_id=?"
      )
      .get(row.stimulusId, inRoom ? ports.commonPrincipalId : row.principalId) as
      | { current_observation_id: string; metadata_json: string }
      | undefined;
    let observation: string;
    let input = payload.input;
    if (existing) {
      observation = existing.current_observation_id;
      input = JSON.parse(existing.metadata_json).input ?? undefined;
    } else {
      let message: OwnerMessageInput = {
        id: row.stimulusId,
        channelKey: row.channelKey,
        occurredAt: row.occurredAt,
        text: payload.text ?? '',
        replyTo: row.replyTo,
        ...(payload.input === undefined ? {} : { payload: payload.input }),
        ...(payload.senderPrincipalId === undefined
          ? {}
          : { senderPrincipalId: payload.senderPrincipalId }),
      };
      if (
        message.payload &&
        typeof message.payload === 'object' &&
        !Array.isArray(message.payload) &&
        'pendingTelegramMessage' in message.payload
      ) {
        if (!ports.prepareDeferredInput)
          throw new Error('Deferred Telegram input requires its gateway preparer');
        message = await ports.prepareDeferredInput(row.principalId, message);
      }
      observation = ports.chat(target).saveOwnerMessage(message);
      input = message.payload;
    }
    runtime.mailbox!.bindInputObservation(row.id, row.stimulusId, observation);
    for (const ref of row.refs) if (ref.refId === row.stimulusId) ref.observationRef = observation;
    // The immutable accepted payload remains the dedupe identity. Native delivery sees
    // the stored projection's prepared attachments rather than downloading them again.
    row.payload = {
      ...(row.payload as object),
      ...(input === undefined ? {} : { input }),
    } as JsonValue;
  };

  /** Hand a common-channel message of an active member without the owner role to their room. */
  const handToRoom = async (row: MailboxRow, sender: string): Promise<boolean> => {
    const person = ports.principals.findById(sender);
    if (
      person?.kind !== 'member' ||
      person.status !== 'active' ||
      !row.stimulusId.startsWith(`telegram:${row.channelKey}:`) ||
      !ports.roomChannels.includes(row.channelKey)
    )
      return false;
    await conversations.serveOnLane(sender);
    // The room session cannot read the common downloads; its files go to the room's own.
    const payload = row.payload as {
      input?: { attachments?: OwnerAttachment[] } & Record<string, unknown>;
    };
    let input = payload.input;
    if (input?.attachments?.length) {
      const room = conversations.open({
        kind: 'member',
        principalId: sender,
        room: row.channelKey,
      });
      const target = join(room.paths.downloadsDir, 'telegram');
      mkdirSync(target, { recursive: true });
      input = {
        ...input,
        attachments: input.attachments.map((attachment) => {
          if (!('path' in attachment)) return attachment;
          const path = join(target, basename(attachment.path));
          copyFileSync(attachment.path, path);
          return { ...attachment, path };
        }),
      };
    }
    // A deterministic handoff ref survives a crash between this append and the common
    // acknowledgement. Mailbox ref identities are global; keep the evidence handles.
    conversations.runtime().accept({
      id: row.stimulusId,
      kind: 'owner_message',
      principalId: sender,
      channelKey: row.channelKey,
      occurredAt: row.occurredAt,
      refs: row.refs.map((ref) => ({ ...ref, refId: `room-handoff:${sender}:${ref.refId}` })),
      replyTo: row.replyTo,
      payload: {
        ...(row.payload as object),
        ...(input === undefined ? {} : { input }),
        senderPrincipalId: sender,
        roomChannel: row.channelKey,
      } as unknown as JsonValue,
    });
    return true;
  };

  return { intake, prepareDeferred, handToRoom };
}
