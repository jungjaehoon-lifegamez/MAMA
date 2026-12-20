import type { Context } from 'grammy';
import type { ConversationTarget } from './turn-contract.js';

type TelegramMessage = NonNullable<Context['message']>;

/**
 * Commands the host answers itself, before any turn: the menu the bot registers and the list
 * /help prints. Any other command text goes to MAMA as an ordinary message.
 */
export const TELEGRAM_HOST_COMMANDS = [
  { command: 'whoami', description: 'Your Telegram ID and how MAMA knows you' },
  { command: 'status', description: 'Whether MAMA is working, and on what' },
  { command: 'stop', description: 'Stop the turn running in this conversation' },
  { command: 'new', description: 'Start this conversation over' },
  { command: 'update', description: 'Update MAMA to the latest release (owners)' },
  { command: 'help', description: 'The commands MAMA answers itself' },
] as const;

export type TelegramHostCommand = (typeof TELEGRAM_HOST_COMMANDS)[number]['command'];

/** What the daemon does for a host command; the gateway only parses, routes and replies. */
export interface TelegramHostCommandPort {
  /** `ownerView`: an owner asking in their own DM, who also sees every conversation. */
  status(target: ConversationTarget, ownerView: boolean): Promise<ChatStatus>;
  /** Start the conversation over, or say it is busy: a running turn keeps its session. */
  startOver(target: ConversationTarget): Promise<'started_over' | 'busy'>;
  /** Stop the turn running in this conversation, or say none runs or one is only starting. */
  stopTurn(target: ConversationTarget): Promise<'stopped' | 'starting' | 'idle'>;
  /**
   * Start `mama update` as a job of its own, which reports to the origin chat; an owner asks, in
   * their DM or the common channel. Refusals are results, so their text reaches the chat.
   */
  update(origin: UpdateOrigin): Promise<UpdateRequestResult>;
}

/** The chat and message an /update came from: the updater's progress goes back there. */
export interface UpdateOrigin {
  readonly chatId: string;
  readonly messageId: number;
}

export type UpdateRequestResult =
  /** `to` is the cached release check's newer version, or null when it names none. */
  | { readonly kind: 'started'; readonly from: string; readonly to: string | null }
  /**
   * It is left alone. `lock`: an updater holds update.lock (a terminal's `mama update`, which
   * reports nowhere, or an /update's); `job`: an /update's job runs, reporting to its own chat.
   */
  | { readonly kind: 'busy'; readonly source: 'lock' | 'job'; readonly since: string }
  /** This message already started an update: a daemon killed before it confirmed its offset. */
  | { readonly kind: 'repeated' }
  /** A checkout: it updates by git, with these steps (install-kind.ts `updateSteps`). */
  | { readonly kind: 'checkout'; readonly steps: readonly string[] }
  /** Neither an npm install nor a checkout. */
  | { readonly kind: 'not_updatable'; readonly reason: string };

/**
 * The host command a message opens with; `other_bot` for a command addressed to another bot
 * (`/status@other_bot`), which is not for MAMA at all; null for anything else, an unknown
 * command included, which stays an ordinary message.
 */
export function hostCommand(
  message: Pick<TelegramMessage, 'text' | 'entities'>,
  botUsername: () => string | undefined
): TelegramHostCommand | 'other_bot' | null {
  const first = message.entities?.[0];
  if (!message.text || first?.type !== 'bot_command' || first.offset !== 0) return null;
  const [name, addressee] = message.text.slice(1, first.length).split('@', 2);
  if (addressee !== undefined && addressee.toLowerCase() !== botUsername()?.toLowerCase())
    return 'other_bot';
  const command = name.toLowerCase();
  return TELEGRAM_HOST_COMMANDS.some((entry) => entry.command === command)
    ? (command as TelegramHostCommand)
    : null;
}

export function helpText(): string {
  return [
    'Commands MAMA answers itself, without a turn:',
    ...TELEGRAM_HOST_COMMANDS.map(({ command, description }) => `/${command}: ${description}`),
    'Anything else goes to MAMA as a message.',
  ].join('\n');
}

export function whoamiText(input: {
  userId: string;
  chatId: string;
  privateChat: boolean;
  commonChannel: boolean;
  principalId: string;
  owner: boolean;
}): string {
  const lines = [
    `Telegram ID: ${input.userId}`,
    `MAMA knows you as ${input.owner ? 'an owner' : 'a member'} (${input.principalId}).`,
  ];
  if (!input.privateChat) {
    const group = `This group (${input.chatId}) is ${input.commonChannel ? "MAMA's common channel" : 'a group MAMA admits'}`;
    lines.push(
      input.owner
        ? `${group}; your messages here run in the common session.`
        : `${group}; your messages here run in your own conversation for this group.`
    );
  }
  return lines.join('\n');
}

export function startOverText(
  result: 'started_over' | 'busy',
  target: ConversationTarget,
  owner: boolean
): string {
  // A member's own conversation is reset with their group conversations (member-session.ts);
  // an owner's group messages go to the common session instead, which this does not reset.
  const memberDm = target.kind === 'member' && target.room === undefined;
  if (result === 'busy')
    return 'MAMA is still busy with work that would carry into a new conversation. Wait a moment, then send /new again.';
  if (memberDm && !owner)
    return 'Started over: your next message, here or in a group, begins a new conversation. What MAMA has saved stays.';
  if (memberDm)
    return 'Started over: your next message here begins a new conversation; the common group goes on until /new there. What MAMA has saved stays.';
  return 'Started over: the next message here begins a new conversation. What MAMA has saved stays.';
}

export function stopText(
  result: 'stopped' | 'starting' | 'idle',
  target: ConversationTarget
): string {
  if (result === 'idle') return 'Nothing is running in this conversation.';
  if (result === 'starting')
    return 'A turn here is starting or finishing. Send /stop again in a moment.';
  return target.kind === 'common'
    ? "Stopped the common session's running turn. A message it was answering is told it was interrupted; anything waiting still runs."
    : 'Stopped the turn running in this conversation. Its message is told it was interrupted; messages sent after it still run.';
}

export function updateText(result: UpdateRequestResult): string {
  if (result.kind === 'busy')
    return result.source === 'job'
      ? `An /update started at ${result.since} still runs; it reports to the chat it was started from. This one starts nothing.`
      : `An update has held the install since ${result.since}; this /update starts nothing.`;
  if (result.kind === 'repeated')
    return 'This /update was already received and started an update. Send /update again for another.';
  if (result.kind === 'checkout')
    return [
      '/update serves npm installs. This install is a checkout, which updates by git:',
      ...result.steps,
    ].join('\n');
  if (result.kind === 'not_updatable')
    return `/update cannot update this install: ${result.reason}`;
  return result.to === null
    ? `Updating ${result.from} to the latest release; progress follows.`
    : `Updating ${result.from} → ${result.to}; progress follows.`;
}

/**
 * What a group is told when the answer names paths (a checkout's steps, why an install cannot be
 * updated): the full answer goes to the owner's DM, as /status keeps the owner's view there.
 * `dm`: whether that DM send went out.
 */
export function updateGroupText(result: UpdateRequestResult, dm: boolean): string {
  const where = dm
    ? 'the details are in your DM'
    : 'MAMA could not send the details to your DM; send /update there';
  return result.kind === 'checkout'
    ? `This install updates by git, not /update; ${where}.`
    : `/update cannot update this install; ${where}.`;
}

/** Who may run /update: an owner, in their own DM or the common channel. */
export const UPDATE_REFUSED =
  'Only an owner can run /update, in their own DM with MAMA or in the common group.';

/** What /status reports; counts beyond the asker's own appear only for owners. */
export interface ChatStatus {
  version: string;
  /** When this daemon started, in the owner's time zone. */
  since: string;
  conversationRunning: boolean;
  /**
   * Inputs not yet done, a running one included: in every conversation for the owner's view,
   * otherwise in this conversation.
   */
  inputsWaiting: number;
  /**
   * Usage and the backend's limit, as lines: every person's in the owner's view, the person's own
   * in their DM, none in a group.
   */
  usage?: string[];
  owner?: {
    turnsRunning: number;
    sources: Array<{ name: string; healthy: boolean }>;
  };
}

export function statusText(status: ChatStatus): string[] {
  const lines = [
    `MAMA ${status.version}, running since ${status.since}`,
    `This conversation: ${status.conversationRunning ? 'a turn is running' : 'idle'}`,
  ];
  if (status.owner === undefined) {
    lines.push(`Inputs not yet done: ${status.inputsWaiting}`, ...(status.usage ?? []));
    return lines;
  }
  lines.push(
    `All conversations: ${status.owner.turnsRunning} turns running, ${status.inputsWaiting} inputs not yet done`
  );
  const failing = status.owner.sources.filter((source) => !source.healthy);
  if (status.owner.sources.length > 0)
    lines.push(
      `Sources: ${status.owner.sources.length - failing.length} of ${status.owner.sources.length} polling` +
        (failing.length > 0 ? `; failing: ${failing.map((source) => source.name).join(', ')}` : '')
    );
  lines.push(...(status.usage ?? []));
  return lines;
}
