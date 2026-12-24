/**
 * What the product adds to a core action registration: which conversations may call the action,
 * and whether its result carries text other people wrote. Each registration states both where it
 * is defined, and every list of actions is read from the catalog, so an action reaches only the
 * conversations it names. Core knows none of this: its dispatcher checks the list it is given.
 */
import { createCatalog, type ActionCatalog, type ActionRegistration } from '@jungjaehoon/mama-core';

/**
 * The conversations that differ in what they may call: the common session, a person's DM with and
 * without the owner role, a room in the common channel, and a room anywhere else.
 */
export const EVERY_CONVERSATION = [
  'common',
  'owner_dm',
  'member_dm',
  'common_room',
  'room',
] as const;
export type ActionCaller = (typeof EVERY_CONVERSATION)[number];

export interface ActionRights {
  /** The conversations that may call the action; one not named here is refused. */
  callers: readonly ActionCaller[];
  /**
   * Its result carries text written outside MAMA (messages, mail, cards, files, channel names), so
   * the model reads it as a quotation. The stored receipt keeps the original.
   */
  quotesExternalText: boolean;
}

export type ProductRegistration = ActionRegistration & ActionRights;

export interface ProductCatalog extends ActionCatalog {
  /** The registered actions a conversation may call. */
  actionsFor(caller: ActionCaller): string[];
  quotesExternalText(action: string): boolean;
}

/** The catalog of the product's registrations; one that does not state its rights stops start-up. */
export function createProductCatalog(
  registrations: readonly ProductRegistration[]
): ProductCatalog {
  for (const { contract, callers, quotesExternalText } of registrations)
    if (!callers?.length || typeof quotesExternalText !== 'boolean')
      throw new Error(
        `Action ${contract.name} does not declare who may call it and whether it quotes external text`
      );
  const quoting = new Set(
    registrations
      .filter(({ quotesExternalText }) => quotesExternalText)
      .map(({ contract }) => contract.name)
  );
  return {
    ...createCatalog(registrations),
    actionsFor: (caller) =>
      registrations
        .filter(({ callers }) => callers.includes(caller))
        .map(({ contract }) => contract.name),
    quotesExternalText: (action) => quoting.has(action),
  };
}
