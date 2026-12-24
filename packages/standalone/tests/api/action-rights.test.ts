import { describe, expect, it } from 'vitest';
import {
  createProductCatalog,
  EVERY_CONVERSATION,
  type ProductRegistration,
} from '../../src/api/action-rights.js';

const action = (name: string, rights: object): ProductRegistration =>
  ({
    contract: { name, summary: name, inputSchema: { type: 'object' } },
    exec: () => null,
    ...rights,
  }) as ProductRegistration;

describe('rights declared where an action is registered', () => {
  it('gives an action only to the conversations it names', () => {
    const catalog = createProductCatalog([
      action('fixture.shared', { callers: EVERY_CONVERSATION, quotesExternalText: false }),
      action('fixture.personal', { callers: ['member_dm'], quotesExternalText: true }),
    ]);
    expect(catalog.actionsFor('member_dm')).toEqual(['fixture.shared', 'fixture.personal']);
    for (const caller of ['common', 'owner_dm', 'common_room', 'room'] as const)
      expect(catalog.actionsFor(caller)).toEqual(['fixture.shared']);
    expect(catalog.quotesExternalText('fixture.personal')).toBe(true);
    expect(catalog.quotesExternalText('fixture.shared')).toBe(false);
  });

  it.each([
    ['nothing', {}],
    ['no conversation', { callers: [], quotesExternalText: false }],
    ['no word on external text', { callers: EVERY_CONVERSATION }],
  ])('refuses to start with a registration that states %s', (_, rights) => {
    expect(() => createProductCatalog([action('fixture.undeclared', rights)])).toThrow(
      'Action fixture.undeclared does not declare who may call it'
    );
  });
});
