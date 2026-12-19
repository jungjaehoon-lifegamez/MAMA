import { isPersonalTurnTextKey } from '../runtime/personal-turns.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomInt } from 'node:crypto';
import type { ActionResult, JudgmentAccess, PrincipalRepository } from '@jungjaehoon/mama-core';
import type { MemberSelection } from '../api/member-enrollment.js';
import { holdsOwnerRole } from '../runtime/owner-authority.js';
import { roomChannel } from '../runtime/principal-access.js';
import { closeSync } from 'node:fs';
import { basename } from 'node:path';

import { Bot, InputFile } from 'grammy';
import type { Context } from 'grammy';
import type { JsonValue } from '@jungjaehoon/mama-core/knowledge';
import { BaseGateway } from './base-gateway.js';
import type {
  ConversationTarget,
  OwnerHostExchangeInput,
  OwnerMessageInput,
  TurnIntake,
} from './turn-contract.js';
import {
  TELEGRAM_HOST_COMMANDS,
  helpText,
  hostCommand,
  startOverText,
  statusText,
  stopText,
  UPDATE_REFUSED,
  updateGroupText,
  updateText,
  whoamiText,
  type TelegramHostCommand,
  type TelegramHostCommandPort,
} from './telegram-commands.js';
import {
  captureTelegramTextFormatting,
  selectTelegramTextEntities,
} from './telegram-text-entities.js';
import {
  formatTelegramMessage,
  isTelegramEntityRejection,
  TELEGRAM_MAX_MESSAGE_LENGTH,
  type TelegramFormattedText,
} from './telegram-format.js';
import { splitMessage } from './message-splitter.js';
import {
  TelegramMessageLedger,
  type OwnerMessageLedger,
  type OwnerSendOptions,
  type TelegramMessageLedgerEntry,
  DEFAULT_INTERRUPTED_NOTICE,
  outboundLedgerKey,
  retirePersonalTurnReceipt,
} from './telegram-message-ledger.js';
import { TelegramResponsePresenter } from './telegram-response-presenter.js';
import {
  OWNER_FILE_MAX_UPLOAD_BYTES,
  openWorkspaceFile,
  readWorkspaceFile,
  workspaceFileIdentity,
  type MemberFileDeliveryContext,
  type TelegramFileDeliveryResult,
} from '../api/file-delivery.js';
import { isDefinitiveTelegramRejection, TelegramJobDeliveryRejected } from './telegram-errors.js';
import { downloadTelegramFiles, telegramFiles } from './telegram-attachments.js';

const TELEGRAM_MAX_LENGTH = 4096;
const MESSAGE_DEDUP_TTL_MS = 60_000;

type TelegramMessage = NonNullable<Context['message']>;
type TelegramApi = Bot['api'];
type SendMessageOther = Parameters<TelegramApi['sendMessage']>[2];
type EditMessageTextOther = Parameters<TelegramApi['editMessageText']>[3];

export interface TelegramGatewayConfig {
  enabled: boolean;
  allowedChats?: string[];
  ownerChatId?: string;
  polling?: boolean;
}

export interface TelegramGatewayOptions {
  token: string;
  intake: TurnIntake;
  registry: Pick<PrincipalRepository, 'resolveByExternal' | 'listRoles' | 'findById'>;
  memberIntake: (principalId: string, roomChannel?: string) => TurnIntake | Promise<TurnIntake>;
  principalPaths: (principalId: string, roomChannel?: string) => { downloadsDir: string };
  config?: Partial<TelegramGatewayConfig>;
  messageLedgerPath?: string;
  messageLedger?: OwnerMessageLedger;
  filesRoot?: string;
  downloadsDir?: string;
  log?: (line: string) => void;
  onFatalError?: (error: unknown) => void;
  /** What the owner is told when a turn on their message was cut off. */
  interruptedNotice?: string;
  onMemberSelection?: (selection: MemberSelection) => Promise<ActionResult>;
  /** Store the final transport receipt as history, outside the owner-message intake. */
  recordMemberSelection?: (exchange: OwnerHostExchangeInput) => void;
  /** The commands the host answers before any turn (/status, /new). */
  hostCommands: TelegramHostCommandPort;
  /** Approval card buttons (approvals.md, A4): a press goes to the host, never to a turn. */
  approvals?: TelegramApprovalPort;
  /**
   * A person's account token, sent in their DM after the host asked for it (approvals.md, P2):
   * taken by the host before the message is recorded, so it never reaches a turn.
   */
  accountReplies?: TelegramAccountReplyPort;
}

export interface TelegramAccountReplyPort {
  /** The completion when this DM message is the awaited token, else null. */
  claim(input: {
    chatId: string;
    principalId: string;
    messageId: number;
    text: string | undefined;
    replyTo: { messageId: number; text: string | undefined };
  }): (() => Promise<void>) | null;
}

export interface TelegramApprovalPort {
  press(input: {
    data: string;
    chatId: string;
    userId: string;
    messageId: number;
  }): Promise<{ answer: string; card?: string }>;
}

interface TelegramCallbackQuery {
  id: string;
  data?: string;
  from: { id: number; is_bot: boolean };
  message?: { message_id: number; chat: { id: number; type: string } };
}

function entityOptions<T>(entities: TelegramFormattedText['entities']): T {
  return { entities } as unknown as T;
}

function telegramErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sendErrorIsEntityOnly(error: unknown): boolean {
  return isTelegramEntityRejection(telegramErrorMessage(error));
}

async function sendFormattedMessage(
  api: TelegramApi,
  chatId: number,
  message: TelegramFormattedText
): Promise<{ message_id: number }> {
  if (message.entities.length === 0) return api.sendMessage(chatId, message.text);
  try {
    return await api.sendMessage(
      chatId,
      message.text,
      entityOptions<SendMessageOther>(message.entities)
    );
  } catch (error) {
    if (!sendErrorIsEntityOnly(error)) throw error;
    return api.sendMessage(chatId, message.text);
  }
}

async function editFormattedMessage(
  api: TelegramApi,
  chatId: number,
  messageId: number,
  message: TelegramFormattedText
): Promise<void> {
  if (message.entities.length === 0) {
    await api.editMessageText(chatId, messageId, message.text);
    return;
  }
  try {
    await api.editMessageText(
      chatId,
      messageId,
      message.text,
      entityOptions<EditMessageTextOther>(message.entities)
    );
  } catch (error) {
    if (!sendErrorIsEntityOnly(error)) throw error;
    await api.editMessageText(chatId, messageId, message.text);
  }
}

function sourceMessageRef(chatId: string, messageId: number): string {
  return `telegram:${chatId}:${messageId}`;
}

function chatIdFromSourceMessageRef(value: string): string {
  const prefix = 'telegram:';
  if (!value.startsWith(prefix)) throw new Error('Telegram source message reference is invalid');
  const rest = value.slice(prefix.length);
  const separator = rest.lastIndexOf(':');
  if (separator <= 0 || !/^\d+$/.test(rest.slice(separator + 1))) {
    throw new Error('Telegram source message reference is invalid');
  }
  return rest.slice(0, separator);
}

/** Telegram personal/common ingress and its durable response transport. */
export class TelegramGateway extends BaseGateway {
  readonly source = 'telegram' as const;

  private readonly token: string;
  private readonly registry: TelegramGatewayOptions['registry'];
  private readonly memberIntake: TelegramGatewayOptions['memberIntake'];
  private readonly principalPaths: TelegramGatewayOptions['principalPaths'];
  private readonly config: TelegramGatewayConfig;
  private readonly filesRoot?: string;
  private readonly downloadsDir?: string;
  private readonly log: (line: string) => void;
  private readonly interruptedNotice: string;
  private readonly onFatalError: (error: unknown) => void;
  private readonly messageLedger: TelegramMessageLedger;
  private readonly chatTails = new Map<string, Promise<void>>();
  private readonly pendingMemberIntakes = new Map<string, number>();
  private stopIntake!: () => void;
  private intakeStopped = new Promise<undefined>((resolve) => {
    this.stopIntake = () => resolve(undefined);
  });
  private readonly enrollmentCompletions = new Set<Promise<void>>();
  private readonly accountReplies: TelegramAccountReplyPort | undefined;
  private readonly commandAnswers = new Set<Promise<void>>();
  private readonly activePresenters = new Map<string, TelegramResponsePresenter>();
  private readonly recentMessageIds = new Map<string, number>();
  private readonly activeChat = new AsyncLocalStorage<{ chatId: string; active: boolean }>();
  private nextEnrollmentRequestId = randomInt(1, 0x7fffffff);
  private readonly pendingEnrollments = new Map<
    string,
    { requestId: number; sourceMessageRef: string; ownerUserId: string; name?: string }
  >();
  private readonly onMemberSelection?: TelegramGatewayOptions['onMemberSelection'];
  private readonly recordMemberSelection?: TelegramGatewayOptions['recordMemberSelection'];
  private readonly hostCommands: TelegramHostCommandPort;
  private readonly approvals: TelegramApprovalPort | undefined;
  private bot: Bot | null = null;
  private lastError: string | null = null;
  private lastMessageAt: number | undefined;

  protected get mentionPattern(): RegExp | null {
    return null;
  }

  constructor(options: TelegramGatewayOptions) {
    super({ intake: options.intake });
    this.token = options.token;
    this.registry = options.registry;
    this.memberIntake = options.memberIntake;
    this.principalPaths = options.principalPaths;
    this.onMemberSelection = options.onMemberSelection;
    this.recordMemberSelection = options.recordMemberSelection;
    this.hostCommands = options.hostCommands;
    this.approvals = options.approvals;
    this.accountReplies = options.accountReplies;
    this.config = {
      enabled: options.config?.enabled ?? true,
      allowedChats: options.config?.allowedChats ?? [],
      ...(options.config?.ownerChatId === undefined
        ? {}
        : { ownerChatId: options.config.ownerChatId }),
      ...(options.config?.polling === undefined ? {} : { polling: options.config.polling }),
    };
    this.filesRoot = options.filesRoot;
    this.downloadsDir = options.downloadsDir;
    this.onFatalError =
      options.onFatalError ??
      ((error) => {
        queueMicrotask(() => {
          throw error;
        });
      });
    this.log = options.log ?? ((line) => console.log(line));
    this.interruptedNotice = options.interruptedNotice ?? DEFAULT_INTERRUPTED_NOTICE;
    const ledgerPath = options.messageLedgerPath ?? process.env.MAMA_TELEGRAM_MESSAGE_LEDGER_PATH;
    if (!options.messageLedger && !ledgerPath?.trim()) {
      throw new Error('Telegram message ledger path is required');
    }
    this.messageLedger =
      options.messageLedger ?? new TelegramMessageLedger(ledgerPath!, { log: this.log });
  }

  async start(): Promise<void> {
    if (this.connected) return;
    this.accepting = true;
    this.intakeStopped = new Promise<undefined>((resolve) => {
      this.stopIntake = () => resolve(undefined);
    });
    if (!this.config.allowedChats?.some((chatId) => chatId.trim().length > 0)) {
      throw new Error('telegram gateway disabled: allowed_chats is not set. Run: mama status');
    }
    if (!this.token.trim()) throw new Error('telegram gateway requires a token');

    try {
      this.bot = new Bot(this.token);
      this.bot.on('message', async (ctx: Context) => {
        if (ctx.message) await this.handleMessage(ctx.message);
      });
      this.bot.on('callback_query:data', async (ctx: Context) => {
        // A press is intake: tracked so a stop drains it, and refused once the gateway stops.
        if (ctx.callbackQuery)
          await this.trackIntake(() =>
            this.handleApprovalPress(ctx.callbackQuery as TelegramCallbackQuery)
          );
      });
      this.bot.catch((error) => {
        this.lastError = telegramErrorMessage(error);
        console.error(`telegram handler failed error=${this.lastError}`);
      });
      await this.bot.init();
      // The menu only lists the commands; they are answered whether or not it is registered,
      // so a failed registration is logged and the gateway runs on.
      const commands = TELEGRAM_HOST_COMMANDS.map(({ command, description }) => ({
        command,
        description,
      }));
      for (const type of ['all_private_chats', 'all_group_chats'] as const) {
        await this.bot.api.setMyCommands(commands, { scope: { type } }).catch((error: unknown) => {
          console.error(
            `telegram command menu failed scope=${type} error=${telegramErrorMessage(error)}`
          );
        });
      }
      this.connected = true;
      this.lastError = null;
      this.emitEvent({ type: 'connected', source: 'telegram', timestamp: new Date() });
      await this.recoverPendingResponses();
      if (this.config.polling !== false) {
        // Polling runs for the life of the process; a failure here means no owner message
        // is ever received, so it is logged, not swallowed.
        this.bot.start().catch((error: unknown) => {
          this.lastError = telegramErrorMessage(error);
          this.connected = false;
          console.error(`telegram polling stopped error=${this.lastError}`);
          this.onFatalError(error);
        });
        console.log(`telegram polling started polling=${this.config.polling ?? 'default'}`);
      } else {
        console.log('telegram polling disabled by config');
      }
    } catch (error) {
      this.lastError = telegramErrorMessage(error);
      if (this.bot) await this.bot.stop().catch(() => {});
      this.bot = null;
      this.connected = false;
      throw error;
    }
  }

  async beginStop(): Promise<void> {
    this.accepting = false;
    this.stopIntake();
    if (this.bot) await this.bot.stop().catch(() => {});
  }

  async drain(): Promise<void> {
    await super.drain();
    await Promise.allSettled([...this.enrollmentCompletions]);
    await Promise.allSettled([...this.commandAnswers]);
    await Promise.allSettled([...this.chatTails.values()]);
  }

  async stop(): Promise<void> {
    await this.beginStop();
    await this.drain();
    this.pendingEnrollments.clear();
    this.bot = null;
    this.connected = false;
    this.recentMessageIds.clear();
    this.emitEvent({ type: 'disconnected', source: 'telegram', timestamp: new Date() });
  }

  /** Delivered inbound identities; message and answer text stay in the durable runtime journal. */

  answered(sourceRef: string): boolean {
    return this.messageLedger.get(sourceRef)?.state === 'delivered';
  }

  /** Final response callback used after a common or personal native turn settles. */
  async deliverResponse(sourceRef: string, response: string): Promise<void> {
    const chatId = chatIdFromSourceMessageRef(sourceRef);
    const existing = this.messageLedger.get(sourceRef);
    if (!existing) throw new Error(`Telegram response has no accepted message ${sourceRef}`);
    if (existing.deliveryTarget && existing.deliveryTarget !== `telegram:${chatId}`) {
      throw new Error('Telegram response destination conflicts with its accepted message');
    }
    if (existing.state === 'delivered') return;
    await this.responseIntake(sourceRef);
    if (existing.state === 'ready' && existing.response !== response) {
      throw new Error('Telegram response conflicts with its durable ledger entry');
    }
    if (existing.state === 'processing')
      this.messageLedger.markReady(sourceRef, response, 'html-v1');
    if (!this.bot || !this.connected) return;
    await this.deliverReadyEntry(sourceRef);
  }

  /** Close one accepted input with the configured host notice, preserving any ready reply. */
  async interruptResponse(sourceRef: string): Promise<void> {
    const entry = this.messageLedger.get(sourceRef);
    if (!entry) throw new Error(`Telegram interruption has no accepted message ${sourceRef}`);
    if (entry.state === 'delivered') return;
    await this.responseIntake(sourceRef);
    if (entry.state === 'processing')
      this.messageLedger.markInterrupted(sourceRef, this.interruptedNotice, 'html-v1');
    await this.deliverReadyEntry(sourceRef);
  }

  async sendMessage(
    chatId: string,
    text: string,
    idempotencyKey?: string,
    options?: OwnerSendOptions
  ): Promise<void> {
    if (!this.bot || !this.connected) throw new Error('Telegram gateway not connected');
    this.requireAllowedChat(chatId);
    const trimmed = text.trim();
    if (!trimmed) return;
    await this.runInChatQueue(chatId, () =>
      this.sendMessageNow(chatId, trimmed, idempotencyKey, options)
    );
  }

  async sendToOwner(
    text: string,
    idempotencyKey: string,
    options?: OwnerSendOptions
  ): Promise<void> {
    const ownerChatId = this.config.ownerChatId?.trim();
    if (!ownerChatId) throw new Error('telegram.owner_chat_id is required for delta delivery');
    await this.sendMessage(ownerChatId, text, idempotencyKey, options);
  }

  /** Host receipt only. The dispatcher never exposes arbitrary member text/destination input. */
  memberTextDelivered(access: JudgmentAccess, operationId: string): boolean {
    const destinations = access.destinations?.filter((target) => target.kind === 'telegram');
    if (destinations?.length !== 1 || !destinations[0]!.id.trim())
      throw new Error('Member text delivery requires exactly one Telegram destination');
    if (!operationId.trim()) throw new Error('Member text operation id is required');
    const entry = this.messageLedger.get(outboundLedgerKey(operationId));
    return (
      entry?.state === 'delivered' && entry.deliveryTarget === `telegram:${destinations[0]!.id}`
    );
  }

  /** Host-only retirement after the mailbox occurrence closes, including inactive recipients. */
  retireMemberJobText(operationId: string): void {
    retirePersonalTurnReceipt(this.messageLedger, operationId);
  }

  async sendMemberText(
    access: JudgmentAccess,
    text: string,
    operationId: string
  ): Promise<boolean> {
    const destinations = access.destinations?.filter((target) => target.kind === 'telegram');
    if (destinations?.length !== 1 || !destinations[0]!.id.trim())
      throw new Error('Member text delivery requires exactly one Telegram destination');
    if (!this.bot || !this.connected) throw new Error('Telegram gateway not connected');
    if (!operationId.trim()) throw new Error('Member text operation id is required');
    const chatId = destinations[0]!.id;
    await this.runInChatQueue(chatId, () => this.sendMessageNow(chatId, text, operationId));
    return this.memberTextDelivered(access, operationId);
  }

  sendFile(
    path: string,
    caption: string | undefined,
    operationId: string,
    member?: MemberFileDeliveryContext
  ): Promise<TelegramFileDeliveryResult> {
    return this.trackDelivery(() => this.sendFileNow(path, caption, operationId, member));
  }

  private async sendFileNow(
    path: string,
    caption: string | undefined,
    operationId: string,
    member?: MemberFileDeliveryContext
  ): Promise<TelegramFileDeliveryResult> {
    if (!this.bot || !this.connected) throw new Error('Telegram gateway not connected');
    if (operationId.trim() === '') throw new Error('Telegram file operation id is required');
    let chatId: string;
    let filesRoot: string;
    if (member) {
      // Only the registry-resolved DM bypasses the owner's file allowlist; input cannot name it.
      const destinations = member.access.destinations?.filter(
        (target) => target.kind === 'telegram'
      );
      if (destinations?.length !== 1 || !destinations[0]!.id.trim())
        throw new Error('Member file delivery requires exactly one Telegram destination');
      chatId = destinations[0]!.id;
      if (roomChannel(member.access) !== undefined) this.requireAllowedChat(chatId);
      filesRoot = member.filesRoot;
    } else {
      const ownerChatId = this.config.ownerChatId?.trim();
      if (!ownerChatId) throw new Error('telegram.owner_chat_id is required for file delivery');
      this.requireAllowedChat(ownerChatId);
      if (!this.filesRoot) throw new Error('Telegram workspace files root is not configured');
      chatId = ownerChatId;
      filesRoot = this.filesRoot;
    }

    const validated = openWorkspaceFile(
      filesRoot,
      path,
      OWNER_FILE_MAX_UPLOAD_BYTES,
      member !== undefined
    );
    try {
      const payloadIdentity = workspaceFileIdentity(validated.fd, caption);
      const claim = this.messageLedger.claim(`file:${operationId}`, {
        deliveryTarget: `telegram:${chatId}`,
        payloadIdentity,
      });
      if (!claim.claimed) {
        if (claim.entry.state === 'delivered') {
          return {
            sentAs: validated.sentAs,
            size: validated.size,
            idempotent: true,
          };
        }
        throw new Error('Telegram file delivery operation is already in progress or uncertain');
      }

      const upload = new InputFile(readWorkspaceFile(validated.fd), basename(validated.path));
      try {
        const sent =
          validated.sentAs === 'photo'
            ? await this.bot.api.sendPhoto(
                chatId,
                upload,
                caption === undefined ? undefined : { caption }
              )
            : await this.bot.api.sendDocument(
                chatId,
                upload,
                caption === undefined ? undefined : { caption }
              );
        this.messageLedger.markDelivered(`file:${operationId}`);
        return {
          messageId: sent.message_id,
          sentAs: validated.sentAs,
          size: validated.size,
        };
      } catch (error) {
        this.messageLedger.markFailed(`file:${operationId}`);
        throw error;
      }
    } finally {
      closeSync(validated.fd);
    }
  }

  /** The source ref was verified as an owner turn by the runtime; only an owner DM can select. */
  async requestMemberEnrollment(
    sourceRef: string,
    requestingOwnerUserId: string,
    name?: string
  ): Promise<void> {
    if (!sourceRef.startsWith('telegram:'))
      throw Object.assign(new Error("Enrollment requires the owner's own Telegram DM"), {
        name: 'denied',
      });
    const ownerUserId = requestingOwnerUserId;
    const chatId = Number(ownerUserId);
    if (!this.bot || !this.onMemberSelection || !this.ownerAllowed(ownerUserId)) {
      throw Object.assign(new Error("Enrollment requires the owner's own Telegram DM"), {
        name: 'denied',
      });
    }
    const requestId = this.nextEnrollmentRequestId;
    this.nextEnrollmentRequestId = requestId === 0x7fffffff ? 1 : requestId + 1;
    this.pendingEnrollments.set(ownerUserId, {
      requestId,
      sourceMessageRef: sourceRef,
      ownerUserId,
      ...(name === undefined ? {} : { name }),
    });
    // Telegram shows a request_users button only on the reply keyboard, under the message box.
    const prompt =
      'Choose one member to enroll with the Choose member button under the message box, not in the chat. If it is hidden, open it with the keyboard icon in the message box.';
    try {
      await this.bot.api.sendMessage(chatId, prompt, {
        reply_markup: {
          one_time_keyboard: true,
          resize_keyboard: true,
          keyboard: [
            [
              {
                text: 'Choose member',
                request_users: { request_id: requestId, user_is_bot: false, max_quantity: 1 },
              },
            ],
          ],
        },
      });
    } catch (error) {
      if (this.pendingEnrollments.get(ownerUserId)?.requestId === requestId)
        this.pendingEnrollments.delete(ownerUserId);
      throw error;
    }
  }

  cancelMemberEnrollment(principalId: string): void {
    for (const ownerUserId of this.pendingEnrollments.keys()) {
      if (
        this.registry.resolveByExternal('telegram', 'private', ownerUserId)?.principalId ===
        principalId
      )
        this.pendingEnrollments.delete(ownerUserId);
    }
  }

  private async completeMemberSelection(
    message: TelegramMessage,
    senderPrincipalId: string
  ): Promise<void> {
    const chatId = String(message.chat.id);
    const ownerUserId = String(message.from!.id);
    if (
      message.chat.type !== 'private' ||
      chatId !== ownerUserId ||
      !this.ownerAllowed(ownerUserId)
    )
      return;
    let receiptText = 'Enrollment selection received.';
    let deliveryVerified = false;
    const sendReceipt = async (text: string): Promise<void> => {
      receiptText = text;
      deliveryVerified = false;
      await this.bot!.api.sendMessage(Number(chatId), text, {
        reply_markup: { remove_keyboard: true },
      });
      deliveryVerified = true;
    };
    try {
      const pending = this.pendingEnrollments.get(ownerUserId);
      const shared = message.users_shared!;
      if (
        !pending ||
        shared.request_id !== pending.requestId ||
        ownerUserId !== pending.ownerUserId
      ) {
        await sendReceipt(
          'Enrollment refused: principal=none connector=telegram namespace=private. No matching pending request; ask again.'
        );
        return;
      }
      // Consume before awaiting the serial host chain, so concurrent duplicate updates cannot enroll.
      this.pendingEnrollments.delete(ownerUserId);
      if (
        shared.users.length !== 1 ||
        !Number.isSafeInteger(shared.users[0]!.user_id) ||
        shared.users[0]!.user_id <= 0
      ) {
        await sendReceipt(
          'Enrollment refused: principal=none connector=telegram namespace=private. Choose exactly one user; ask again.'
        );
        return;
      }
      await sendReceipt('Enrollment selection received.');
      let result: ActionResult;
      try {
        result = await this.onMemberSelection!({
          sourceMessageRef: pending.sourceMessageRef,
          ownerUserId,
          userId: String(shared.users[0]!.user_id),
          ...(pending.name === undefined ? {} : { name: pending.name }),
        });
      } catch (error) {
        // The request is already consumed; the owner must still learn the outcome.
        console.error('[telegram] member enrollment failed');
        result = {
          status: 'failed',
          error: {
            kind: 'internal',
            code: 'enrollment_failed',
            message: error instanceof Error ? error.message : String(error),
          },
        };
      }
      const data =
        result.status === 'completed'
          ? (result.data as {
              status: string;
              principalId: string | null;
              connector: string;
              namespace: string;
              message?: string;
            })
          : {
              status: 'refused',
              principalId: null,
              connector: 'telegram',
              namespace: 'private',
              message: result.error.message,
            };
      await sendReceipt(
        `Enrollment ${data.status}: principal=${data.principalId ?? 'none'} connector=${data.connector} namespace=${data.namespace}${data.message ? `. ${data.message}` : ''}`
      );
    } finally {
      // The gateway owns every outcome and the exact last text it tried to deliver.
      // Never pass users_shared payloads to conversation storage or owner-message intake.
      try {
        this.recordMemberSelection?.({
          message: {
            id: sourceMessageRef(chatId, message.message_id),
            channelKey: chatId,
            senderPrincipalId,
            occurredAt: message.date * 1000,
            text: 'Member selection for enrollment (Choose member button)',
            // manage.member.list finds the receipts by this marker, not by the text.
            payload: { enrollmentSelection: true },
          },
          reply: { text: receiptText, occurredAt: Date.now(), deliveryVerified },
        });
      } catch (error) {
        // A throw from finally would replace a send error already in flight; both must surface.
        console.error(
          `[telegram] enrollment receipt record failed: ${telegramErrorMessage(error)}`
        );
      }
    }
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getLastMessageAt(): number | undefined {
    return this.lastMessageAt;
  }

  private ownerAllowed(userId: string): boolean {
    const principal = this.registry.resolveByExternal('telegram', 'private', userId);
    return (
      principal?.kind === 'member' &&
      principal.status === 'active' &&
      holdsOwnerRole(this.registry, principal.principalId)
    );
  }

  private async responseIntake(sourceRef: string): Promise<TurnIntake> {
    const chatId = chatIdFromSourceMessageRef(sourceRef);
    const recipient = this.registry.resolveByExternal('telegram', 'private', chatId);
    if (recipient) {
      if (recipient.kind !== 'member' || recipient.status !== 'active') {
        throw new Error('Telegram DM response requires its registered active member');
      }
      return this.memberIntake(recipient.principalId);
    }
    this.requireAllowedChat(chatId);
    // A room turn records its member on the ledger; a common message handed to a member's room
    // is found through the durable room input, so a crash between the two cannot misroute it.
    const principalId =
      this.messageLedger.get(sourceRef)?.principalId ?? this.intake.handedOffTo?.(sourceRef);
    if (principalId !== undefined) {
      const member = this.registry.findById(principalId);
      if (member?.kind !== 'member' || member.status !== 'active')
        throw new Error('Telegram room response requires its recorded active member');
      return this.memberIntake(principalId, chatId);
    }
    return this.intake;
  }

  /** An approval card: the host's HTML and two buttons. Returns the card's message id. */
  async sendApprovalCard(
    chatId: string,
    html: string,
    buttons: { approve: string; reject: string }
  ): Promise<number> {
    const sent = await this.bot!.api.sendMessage(Number(chatId), html, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'Approve', callback_data: buttons.approve },
            { text: 'Reject', callback_data: buttons.reject },
          ],
        ],
      },
    });
    return sent.message_id;
  }

  /** The host's prompt for an account token (approvals.md, P2): the reply box opens for it. */
  async sendAccountPrompt(chatId: string, text: string): Promise<number> {
    const sent = await this.bot!.api.sendMessage(Number(chatId), text, {
      reply_markup: { force_reply: true, input_field_placeholder: 'token' },
    });
    return sent.message_id;
  }

  /** The host's answer to an account token in the person's own DM: connected, or why not. */
  async sendAccountNote(chatId: string, text: string): Promise<void> {
    await this.bot!.api.sendMessage(Number(chatId), text);
  }

  /** Deletes a message the person sent: their account token, once the host has it. */
  async deleteChatMessage(chatId: string, messageId: number): Promise<void> {
    await this.bot!.api.deleteMessage(Number(chatId), messageId);
  }

  /** Replace an approval card's text and remove its buttons (expiry, recovery). */
  async editApprovalCard(chatId: string, messageId: number, html: string): Promise<void> {
    await this.bot!.api.editMessageText(Number(chatId), messageId, html, {
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [] },
    });
  }

  /**
   * A card button. The host decides it (who pressed, the nonce, the expiry); no turn sees it.
   * Every press is answered, so Telegram stops the button's spinner.
   */
  private async handleApprovalPress(query: TelegramCallbackQuery): Promise<void> {
    const answer = (text: string) =>
      this.bot!.api.answerCallbackQuery(query.id, { text: text.slice(0, 200) });
    const chat = query.message?.chat;
    if (!chat || query.data === undefined || query.from.is_bot)
      return void (await answer('Not an approval.'));
    const chatId = String(chat.id);
    const userId = String(query.from.id);
    const allowed =
      (chat.type === 'private' && chatId === userId) || this.config.allowedChats?.includes(chatId);
    if (!allowed) return void (await answer('This chat cannot decide approvals.'));
    if (!this.approvals) return void (await answer('Approvals are not available.'));
    let result: { answer: string; card?: string };
    try {
      result = await this.approvals.press({
        data: query.data,
        chatId,
        userId,
        messageId: query.message!.message_id,
      });
    } catch (error) {
      this.log(`telegram approval press failed error=${telegramErrorMessage(error)}`);
      return void (await answer('The approval could not be handled; the log has the error.'));
    }
    // The outcome on the card matters more than the toast: a press answered too late (Telegram
    // refuses old queries) still gets its card edited.
    try {
      await answer(result.answer);
    } catch (error) {
      this.log(`telegram approval answer failed error=${telegramErrorMessage(error)}`);
    }
    if (result.card !== undefined)
      await this.bot!.api.editMessageText(Number(chatId), query.message!.message_id, result.card, {
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [] },
      });
  }

  private requireAllowedChat(chatId: string): void {
    if (!this.config.allowedChats?.includes(chatId)) {
      throw new Error('Telegram destination is not allowlisted');
    }
  }

  private handleMessage(message: TelegramMessage): Promise<void> {
    return this.trackIntake(() => this.handleMessageInput(message));
  }

  private async handleMessageInput(message: TelegramMessage): Promise<void> {
    if (!message.chat || !message.from) return;
    const chatId = String(message.chat.id);
    const userId = String(message.from.id);
    const principal = this.registry.resolveByExternal('telegram', 'private', userId);
    const privateChat = message.chat.type === 'private';
    const admitted =
      principal?.kind === 'member' &&
      principal.status === 'active' &&
      (privateChat || this.config.allowedChats?.includes(chatId));
    if (message.from.is_bot || !admitted) {
      if (principal?.status === 'suspended') this.cancelMemberEnrollment(principal.principalId);
      const chatHash = createHash('sha256').update(`chat\0${chatId}`).digest('hex');
      const senderHash = createHash('sha256').update(`sender\0${userId}`).digest('hex');
      console.warn(
        `telegram message dropped reason=non_owner chat_hash=${chatHash} sender_hash=${senderHash}`
      );
      return;
    }

    if (message.users_shared) {
      // Enrollment can wait for running member turns. Let polling admit other updates while
      // the host completion sends and records its own final receipt.
      const completion = this.completeMemberSelection(message, principal!.principalId).catch(
        (error) =>
          this.log(`telegram enrollment completion failed error=${telegramErrorMessage(error)}`)
      );
      this.enrollmentCompletions.add(completion);
      void completion.finally(() => this.enrollmentCompletions.delete(completion));
      return;
    }

    const principalId = principal!.principalId;
    // A host command is answered now, ahead of any intake waiting in this chat.
    const command = hostCommand(message, () => this.bot!.botInfo.username);
    if (command === 'other_bot') return;
    // A reply to the host's account prompt carries a token: taken here, before anything records
    // it, whatever the host still remembers of the prompt (#589 review).
    const repliedTo = message.reply_to_message;
    if (
      command === null &&
      privateChat &&
      repliedTo?.from !== undefined &&
      repliedTo.from.id === this.bot!.botInfo.id
    ) {
      const completion = this.accountReplies?.claim({
        chatId,
        principalId,
        messageId: message.message_id,
        text: message.text ?? message.caption,
        replyTo: { messageId: repliedTo.message_id, text: repliedTo.text },
      });
      if (completion) {
        const done = completion().catch((error) =>
          this.log(`telegram account connect failed error=${telegramErrorMessage(error)}`)
        );
        this.enrollmentCompletions.add(done);
        void done.finally(() => this.enrollmentCompletions.delete(done));
        return;
      }
    }
    if (command !== null) {
      // /new may wait for a member to be served; polling admits other updates meanwhile.
      const answer = this.answerHostCommand(message, command, principalId).catch((error) =>
        this.log(
          `telegram host command reply failed command=${command} error=${telegramErrorMessage(error)}`
        )
      );
      this.commandAnswers.add(answer);
      void answer.finally(() => this.commandAnswers.delete(answer));
      return;
    }
    const recorded = this.messageLedger.get(sourceMessageRef(chatId, message.message_id));
    const memberRoom =
      !privateChat && (recorded ? recorded.principalId !== undefined : !this.ownerAllowed(userId));
    const selectedIntake = () =>
      privateChat || memberRoom
        ? this.memberIntake(principalId, memberRoom ? chatId : undefined)
        : this.intake;
    const queued = (intake?: TurnIntake | Promise<TurnIntake>) => {
      const selected = selectTelegramTextEntities(message);
      const files = telegramFiles(message);
      if (!selected.text.trim() && files.length === 0) return;
      const ref = sourceMessageRef(chatId, message.message_id);
      const claim = this.claimMessage(message, privateChat || memberRoom ? principalId : undefined);
      this.pendingMemberIntakes.set(chatId, (this.pendingMemberIntakes.get(chatId) ?? 0) + 1);
      void this.runInChatQueue(chatId, async () => {
        const target = await Promise.race([
          Promise.resolve(intake ?? selectedIntake()),
          this.intakeStopped,
        ]);
        // The claimed inbound ledger already preserves this wait. Stop leaves it for startup
        // interruption recovery rather than waiting for a directory/model slot to open.
        if (!target || !this.accepting) return;
        await this.acceptMessage(message, principalId, target, claim.claimed ? ref : undefined);
      })
        .catch((error) => {
          this.lastError = telegramErrorMessage(error);
          this.log(`telegram deferred intake failed error=${this.lastError}`);
        })
        .finally(() => {
          const pending = this.pendingMemberIntakes.get(chatId)! - 1;
          if (pending) this.pendingMemberIntakes.set(chatId, pending);
          else this.pendingMemberIntakes.delete(chatId);
        });
    };
    // While an intake for this chat waits, every later message queues behind it, whichever
    // session it selects, so the group's order holds.
    if (this.pendingMemberIntakes.has(chatId)) {
      queued();
      return;
    }
    const intake = selectedIntake();
    if ('then' in intake) {
      queued(intake);
      return;
    }
    await this.acceptMessage(message, principalId, intake);
  }

  /** Answer a host command in the chat it came from; no turn and no stored message. */
  private async answerHostCommand(
    message: TelegramMessage,
    command: TelegramHostCommand,
    principalId: string
  ): Promise<void> {
    const chatId = String(message.chat.id);
    const userId = String(message.from!.id);
    const privateChat = message.chat.type === 'private';
    const owner = this.ownerAllowed(userId);
    // Owners in the common group speak in the common session; everyone else in their own.
    const target: ConversationTarget =
      !privateChat && owner
        ? { kind: 'common' }
        : { kind: 'member', principalId, ...(privateChat ? {} : { room: chatId }) };
    let text: string;
    try {
      if (command === 'help') text = helpText();
      else if (command === 'whoami')
        text = whoamiText({
          userId,
          chatId,
          privateChat,
          commonChannel: chatId === this.config.ownerChatId,
          principalId,
          owner,
        });
      else if (command === 'status')
        // Everyone in a group reads the reply, so the owner's view of every conversation stays
        // in the owner's DM.
        text = statusText(await this.hostCommands.status(target, owner && privateChat)).join('\n');
      else if (command === 'stop')
        text = stopText(await this.hostCommands.stopTurn(target), target);
      else if (command === 'update') text = await this.answerUpdate(message, owner, privateChat);
      else text = startOverText(await this.hostCommands.startOver(target), target, owner);
    } catch (error) {
      this.log(
        `telegram host command failed command=${command} error=${telegramErrorMessage(error)}`
      );
      text = `MAMA could not answer /${command}; its log has the error.`;
    }
    // An owner's /status lists every person, which can pass Telegram's message limit.
    for (const [index, chunk] of splitMessage(text, {
      maxLength: TELEGRAM_MAX_MESSAGE_LENGTH,
    }).entries())
      await this.bot!.api.sendMessage(
        Number(chatId),
        chunk,
        index === 0
          ? {
              reply_parameters: {
                message_id: message.message_id,
                allow_sending_without_reply: true,
              },
            }
          : {}
      );
    this.log(`telegram host command=${command} chat=${privateChat ? 'private' : 'group'}`);
  }

  /**
   * /update: an owner in their DM or the common channel; an owner in another group is refused
   * too, since its members would read the progress. An answer that names paths goes to the
   * owner's DM, and the group is told so.
   */
  private async answerUpdate(
    message: TelegramMessage,
    owner: boolean,
    privateChat: boolean
  ): Promise<string> {
    const chatId = String(message.chat.id);
    if (!owner || (!privateChat && chatId !== this.config.ownerChatId)) return UPDATE_REFUSED;
    const result = await this.hostCommands.update({ chatId, messageId: message.message_id });
    if (privateChat || (result.kind !== 'checkout' && result.kind !== 'not_updatable'))
      return updateText(result);
    let dm = true;
    try {
      await this.bot!.api.sendMessage(message.from!.id, updateText(result));
    } catch (error) {
      dm = false;
      this.log(`telegram /update details not sent to DM error=${telegramErrorMessage(error)}`);
    }
    return updateGroupText(result, dm);
  }

  private async acceptMessage(
    message: TelegramMessage,
    principalId: string,
    intake: TurnIntake,
    queuedClaim?: string
  ): Promise<void> {
    const chatId = String(message.chat.id);
    const privateChat = message.chat.type === 'private';
    const principal = this.registry.resolveByExternal(
      'telegram',
      'private',
      String(message.from!.id)
    );
    if (principal?.principalId !== principalId || principal.status !== 'active') {
      const chatHash = createHash('sha256').update(`chat\0${chatId}`).digest('hex');
      const senderHash = createHash('sha256').update(`sender\0${message.from!.id}`).digest('hex');
      console.warn(
        `telegram message dropped reason=principal_inactive chat_hash=${chatHash} sender_hash=${senderHash}`
      );
      return;
    }
    const ref = sourceMessageRef(chatId, message.message_id);
    const now = Date.now();
    const previous = this.recentMessageIds.get(ref);
    if (previous !== undefined && now - previous <= MESSAGE_DEDUP_TTL_MS) return;
    this.recentMessageIds.set(ref, now);
    for (const [key, timestamp] of this.recentMessageIds) {
      if (now - timestamp > MESSAGE_DEDUP_TTL_MS) this.recentMessageIds.delete(key);
    }

    const durable = this.messageLedger.get(ref);
    if (durable?.state === 'delivered') return;
    if (durable?.state === 'ready') {
      await this.deliverReadyEntry(ref);
      return;
    }
    if (durable?.state === 'processing' && this.activePresenters.has(ref)) return;
    if (durable?.state === 'processing' && intake.isPending?.(ref)) return;
    if (durable?.state === 'processing' && queuedClaim !== ref) {
      await this.interruptResponse(ref);
      return;
    }

    const selected = selectTelegramTextEntities(message);
    const files = telegramFiles(message);
    if (!selected.text.trim() && files.length === 0) return;
    const formatting = captureTelegramTextFormatting(
      selected.field,
      selected.text,
      selected.entities
    );
    const memberRoom =
      !privateChat &&
      (durable ? durable.principalId !== undefined : !holdsOwnerRole(this.registry, principalId));
    const ledgerEntry = this.claimMessage(
      message,
      privateChat || memberRoom ? principalId : undefined
    ).entry;
    if (intake.deferIncoming?.()) {
      intake.acceptOwnerMessage({
        id: ref,
        channelKey: chatId,
        senderPrincipalId: principalId,
        occurredAt: message.date * 1000,
        text: selected.text,
        payload: { pendingTelegramMessage: JSON.parse(JSON.stringify(message)) },
      });
      const pendingPresenter = this.createResponsePresenter(ref, Number(message.chat.id));
      this.activePresenters.set(ref, pendingPresenter);
      await pendingPresenter.start();
      return;
    }
    const presenter = this.createResponsePresenter(ref, Number(message.chat.id));
    this.activePresenters.set(ref, presenter);
    try {
      if (ledgerEntry.state !== 'ready') await presenter.start();
      const attachments = await downloadTelegramFiles(files, {
        api: this.bot!.api,
        token: this.token,
        downloadsDir:
          privateChat || memberRoom
            ? this.principalPaths(principal!.principalId, memberRoom ? chatId : undefined)
                .downloadsDir
            : this.downloadsDir,
        messageId: message.message_id,
      });
      const input: OwnerMessageInput = {
        id: ref,
        channelKey: chatId,
        senderPrincipalId: principal!.principalId,
        occurredAt: message.date * 1000,
        text: selected.text.trim()
          ? selected.text
          : attachments.map(({ name }) => `[file: ${name}]`).join('\n'),
        ...(formatting === undefined && attachments.length === 0
          ? {}
          : {
              payload: {
                ...(formatting === undefined ? {} : { telegramFormatting: formatting }),
                ...(attachments.length === 0 ? {} : { attachments }),
              } as unknown as JsonValue,
            }),
      };
      intake.acceptOwnerMessage(input);
      this.emitEvent({
        type: 'message_received',
        source: 'telegram',
        timestamp: new Date(),
        data: { sourceMessageRef: ref },
      });
    } catch (error) {
      this.activePresenters.delete(ref);
      throw error;
    }
  }

  /** Host preparation of a transport-verified envelope accepted while the member was retired. */
  async prepareDeferredMemberInput(
    principalId: string,
    input: OwnerMessageInput
  ): Promise<OwnerMessageInput> {
    const payload = input.payload as unknown as { pendingTelegramMessage: TelegramMessage };
    const message = payload.pendingTelegramMessage;
    const person = this.registry.resolveByExternal('telegram', 'private', String(message.from!.id));
    if (
      person?.principalId !== principalId ||
      person.status !== 'active' ||
      sourceMessageRef(String(message.chat.id), message.message_id) !== input.id
    )
      throw new Error('Deferred Telegram input does not belong to this active person');
    const selected = selectTelegramTextEntities(message);
    const formatting = captureTelegramTextFormatting(
      selected.field,
      selected.text,
      selected.entities
    );
    const attachments = await downloadTelegramFiles(telegramFiles(message), {
      api: this.bot!.api,
      token: this.token,
      // A member's room message downloads into that room session's paths.
      downloadsDir: this.principalPaths(
        principalId,
        message.chat.type === 'private' ? undefined : String(message.chat.id)
      ).downloadsDir,
      messageId: message.message_id,
    });
    return {
      ...input,
      text: selected.text.trim()
        ? selected.text
        : attachments.map(({ name }) => `[file: ${name}]`).join('\n'),
      payload: {
        ...(formatting === undefined ? {} : { telegramFormatting: formatting }),
        ...(attachments.length ? { attachments } : {}),
      } as unknown as JsonValue,
    };
  }

  private claimMessage(message: TelegramMessage, principalId?: string) {
    const selected = selectTelegramTextEntities(message);
    const files = telegramFiles(message);
    const inputIdentity = createHash('sha256')
      .update(`${selected.text}\0${files.map(({ file }) => file.file_unique_id).join(',')}`)
      .digest('hex');
    const chatId = String(message.chat.id);
    return this.messageLedger.claim(sourceMessageRef(chatId, message.message_id), {
      deliveryTarget: `telegram:${chatId}`,
      payloadIdentity: inputIdentity,
      ...(principalId === undefined ? {} : { principalId }),
    });
  }

  async updateProgress(ref: string, principalId: string | undefined, text: string): Promise<void> {
    const chatId = /^telegram:(-?[1-9]\d*):\d+$/.exec(ref)?.[1];
    if (!chatId || !this.activePresenters.has(ref)) return;
    await this.runInChatQueue(chatId, async () => {
      const entry = this.messageLedger.get(ref);
      if (entry?.state !== 'processing' || entry.principalId !== principalId || !this.connected)
        return;
      if (principalId === undefined) {
        // Only common group receipts omit the member binding. Never follow a room handoff.
        if (
          !chatId.startsWith('-') ||
          !this.config.allowedChats?.includes(chatId) ||
          entry.deliveryTarget !== 'telegram:' + chatId ||
          this.intake.handedOffTo?.(ref) !== undefined
        )
          return;
      } else {
        if (chatId.startsWith('-')) return;
        const person = this.registry.resolveByExternal('telegram', 'private', chatId);
        if (person?.principalId !== principalId || !this.ownerAllowed(chatId)) return;
      }
      const presenter = this.activePresenters.get(ref);
      if (!presenter) return;
      try {
        await presenter.progress(text);
      } catch {
        this.log('telegram progress edit failed; final delivery remains pending');
      }
    });
  }

  private createResponsePresenter(sourceRef: string, chatId: number): TelegramResponsePresenter {
    if (!this.bot) throw new Error('Telegram gateway not connected');
    return new TelegramResponsePresenter(
      {
        send: (content) =>
          sendFormattedMessage(this.bot!.api, chatId, content).then((sent) =>
            String(sent.message_id)
          ),
        editProgress: async (handle, text) => {
          await this.bot!.api.editMessageText(chatId, Number(handle), text, {
            link_preview_options: { is_disabled: true },
          });
        },
        edit: (handle, content) =>
          editFormattedMessage(this.bot!.api, chatId, Number(handle), content),
        delete: async (handle) => {
          await this.bot!.api.deleteMessage(chatId, Number(handle));
        },
      },
      {
        log: this.log,
        resumeFromChunk: this.messageLedger.get(sourceRef)?.nextChunkIndex ?? 0,
        chunkFormat: this.messageLedger.get(sourceRef)?.chunkFormat ?? 'html-v1',
        withDelivery: (send) => this.runInChatQueue(String(chatId), send, true),
        onChunkProgress: (nextIndex, uncertain) => {
          const entry = this.messageLedger.get(sourceRef);
          if (entry?.state === 'ready') {
            this.messageLedger.markDeliveryProgress(sourceRef, nextIndex, uncertain);
          }
        },
      }
    );
  }

  private async deliverReadyEntry(sourceRef: string): Promise<void> {
    const entry = this.messageLedger.get(sourceRef);
    if (!entry || entry.state === 'delivered') return;
    if (entry.response === undefined) throw new Error('Telegram ready entry has no response');
    const chatId = Number(chatIdFromSourceMessageRef(sourceRef));
    await this.runInChatQueue(
      String(chatId),
      async () => {
        const current = this.messageLedger.get(sourceRef);
        if (!current || current.state === 'delivered') return;
        if (current.deliveryUncertain) throw new Error('Telegram response delivery is uncertain');
        const intake = await this.responseIntake(sourceRef);
        const presenter =
          this.activePresenters.get(sourceRef) ?? this.createResponsePresenter(sourceRef, chatId);
        try {
          await presenter.finalize(current.response!);
        } finally {
          this.activePresenters.delete(sourceRef);
        }
        // All chunks are confirmed; archive before the ledger drops the ready text.
        // Legacy ready entries cannot distinguish an agent reply from a host notice.
        if (current.responseAuthor === undefined) {
          this.log(
            `telegram reply archive skipped key=${sourceRef} reason=missing_response_author`
          );
        } else if (
          current.responseAuthor === 'host' &&
          intake.hasOwnerMessage?.(sourceRef) === false
        ) {
          // An intake interrupted before storage has no original to attach its notice to.
          this.log(`telegram reply archive skipped key=${sourceRef} reason=missing_owner_message`);
        } else {
          intake.recordOwnerReply({
            messageRef: sourceRef,
            text: current.response!,
            occurredAt: this.messageLedger.get(sourceRef)!.updatedAt,
            author: current.responseAuthor,
            deliveryVerified: true,
          });
        }
        this.messageLedger.markDelivered(sourceRef);
        this.lastMessageAt = Date.now();
        this.emitEvent({
          type: 'message_sent',
          source: 'telegram',
          timestamp: new Date(),
          data: { sourceMessageRef: sourceRef },
        });
      },
      true
    );
  }

  async recoverPendingResponses(): Promise<void> {
    for (const entry of this.messageLedger.listUndelivered()) await this.recoverEntry(entry);
  }

  /**
   * Recover one owner message as startup recovery does, for an input parked uncertain while the
   * daemon runs (a turn stopped with /stop, or timed out): every other message still in flight
   * keeps its turn and its answer.
   */
  async recoverResponse(sourceRef: string): Promise<void> {
    const entry = this.messageLedger.get(sourceRef);
    if (entry && entry.state !== 'delivered') await this.recoverEntry(entry);
  }

  private async recoverEntry(entry: TelegramMessageLedgerEntry): Promise<void> {
    try {
      if (entry.deliveryUncertain) {
        this.log(
          `telegram delivery requires reconciliation key=${entry.key} state=${entry.state} next_chunk_index=${entry.nextChunkIndex ?? 0}`
        );
        return;
      }
      if (entry.key.startsWith('outbound:') && entry.state === 'ready') {
        // Personal turn recovery belongs to mailbox reconciliation, which checks the current person
        // and input before sending. Gateway startup cannot establish that authority.
        if (entry.idempotencyKey && isPersonalTurnTextKey(entry.idempotencyKey)) return;
        const chatId = entry.deliveryTarget?.slice('telegram:'.length);
        if (!entry.deliveryTarget?.startsWith('telegram:') || !chatId) {
          throw new Error('Telegram outbound entry has no valid destination');
        }
        if (!this.config.allowedChats?.includes(chatId)) {
          const recipient = this.registry.resolveByExternal('telegram', 'private', chatId);
          if (recipient?.kind !== 'member' || recipient.status !== 'active') return;
        }
        await this.runInChatQueue(chatId, () => this.deliverOutboundEntry(entry.key, chatId));
        return;
      }
      if (!entry.key.startsWith('telegram:')) return;
      const intake = await this.responseIntake(entry.key);
      if (entry.state === 'ready' && entry.response !== undefined) {
        await this.deliverReadyEntry(entry.key);
        return;
      }
      if (entry.state === 'processing' && !intake.isPending?.(entry.key)) {
        await this.interruptResponse(entry.key);
      }
    } catch (error) {
      // Delivery already recorded its progress; one entry must not keep polling from starting.
      this.log(`telegram recovery failed key=${entry.key} error=${telegramErrorMessage(error)}`);
    }
  }

  private async sendMessageNow(
    chatId: string,
    text: string,
    idempotencyKey?: string,
    options?: OwnerSendOptions
  ): Promise<void> {
    if (!this.bot) throw new Error('Telegram gateway not connected');
    const chunks = formatTelegramMessage(text, TELEGRAM_MAX_LENGTH, 'html-v1');
    if (!idempotencyKey) {
      for (const chunk of chunks) await sendFormattedMessage(this.bot.api, Number(chatId), chunk);
      return;
    }

    const key = outboundLedgerKey(idempotencyKey);
    const binding = {
      deliveryTarget: `telegram:${chatId}`,
      payloadIdentity: createHash('sha256').update(text).digest('hex'),
      idempotencyKey,
      keepDeliveredOnPayloadChange: true,
    };
    const existing = this.messageLedger.claim(key, binding).entry;
    if (existing.state === 'delivered') return;
    // Keep the rejection until the occurrence closes. A restart in between must not send it.
    if (isPersonalTurnTextKey(idempotencyKey) && existing.state === 'failed')
      throw new TelegramJobDeliveryRejected('Personal job DM delivery was already rejected');
    if (existing.state !== 'ready') this.messageLedger.markReady(key, text, 'html-v1');
    else if (existing.deliveryUncertain && options?.resendUncertain) {
      // Owner decision 2026-11-13: a notification that may not have arrived is sent again; a
      // duplicate costs less than a lost one. Confirmed chunks are not repeated.
      const from = existing.nextChunkIndex ?? 0;
      this.messageLedger.markDeliveryProgress(key, from, false);
      this.log(
        `telegram outbound sent again after an uncertain send idempotency_key=${JSON.stringify(idempotencyKey)} from_chunk=${from}`
      );
    }
    await this.deliverOutboundEntry(key, chatId);
  }

  private async deliverOutboundEntry(key: string, chatId: string): Promise<void> {
    const entry = this.messageLedger.get(key);
    if (!entry) throw new Error(`Telegram outbound entry is missing: ${key}`);
    if (entry.state === 'delivered') return;
    if (entry.deliveryUncertain) throw new Error('Telegram outbound delivery is uncertain');
    if (!this.bot) throw new Error('Telegram gateway not connected');
    if (entry.response === undefined) throw new Error('Telegram outbound entry has no response');
    // markReady persists both fields; inventing them could resend chunks or change their formatting.
    if (entry.chunkFormat === undefined || entry.nextChunkIndex === undefined) {
      throw new Error('Telegram outbound entry has incomplete delivery metadata');
    }
    const chunks = formatTelegramMessage(entry.response, TELEGRAM_MAX_LENGTH, entry.chunkFormat);
    const start = entry.nextChunkIndex;
    for (let index = start; index < chunks.length; index += 1) {
      this.messageLedger.markDeliveryProgress(key, index, true);
      try {
        const sent = await sendFormattedMessage(this.bot.api, Number(chatId), chunks[index]!);
        this.messageLedger.markDeliveryProgress(key, index + 1, false, sent.message_id);
      } catch (error) {
        if (isDefinitiveTelegramRejection(error)) {
          // A personal turn refusal is final. Never persist a retryable ready receipt before its failure.
          if (entry.idempotencyKey && isPersonalTurnTextKey(entry.idempotencyKey))
            this.messageLedger.markFailed(key);
          else this.messageLedger.markDeliveryProgress(key, index, false);
        }
        throw error;
      }
    }
    this.messageLedger.markDelivered(key);
    this.log(
      `telegram outbound delivered idempotency_key=${JSON.stringify(entry.idempotencyKey)} message_ids=${JSON.stringify(this.messageLedger.get(key)!.messageIds ?? [])}`
    );
  }

  private async runInChatQueue<T>(
    chatId: string,
    work: () => Promise<T>,
    allowReentrant = false
  ): Promise<T> {
    const active = this.activeChat.getStore();
    if (allowReentrant && active?.active && active.chatId === chatId) return work();
    const previous = this.chatTails.get(chatId);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const current = (previous ?? Promise.resolve()).catch(() => {}).then(() => gate);
    this.chatTails.set(chatId, current);
    const context = { chatId, active: true };
    try {
      if (previous) await previous.catch(() => {});
      return await this.activeChat.run(context, work);
    } finally {
      context.active = false;
      release();
      if (this.chatTails.get(chatId) === current) this.chatTails.delete(chatId);
    }
  }
}

export type { TelegramMessageLedgerEntry };
