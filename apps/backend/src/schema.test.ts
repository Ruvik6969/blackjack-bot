import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handSchema } from './routes.js';

const valid = {
  playerCards: 'T,6',
  dealerCards: 'A',
  action: 'surrender',
  recommended: 'surrender',
  result: 'surrender',
  bet: 10,
  payout: -5,
  ev: -0.5,
  trueCount: 1.4,
  rules: { decks: 6 },
  detail: { win: 0.2 },
};

describe('hand payload validation', () => {
  it('accepts a complete hand', () => {
    assert.equal(handSchema.safeParse(valid).success, true);
  });

  it('accepts nulls for the fields a hand may genuinely not have', () => {
    // A natural or a busted hand has no recommendation, and counting can be switched off.
    const result = handSchema.safeParse({ ...valid, recommended: null, trueCount: null, detail: null });
    assert.equal(result.success, true);
  });

  it('accepts those fields being absent entirely', () => {
    const { recommended, trueCount, detail, ...rest } = valid;
    assert.equal(handSchema.safeParse(rest).success, true);
  });

  it('rejects an unknown result', () => {
    assert.equal(handSchema.safeParse({ ...valid, result: 'jackpot' }).success, false);
  });

  it('rejects a non-finite or absurd number', () => {
    assert.equal(handSchema.safeParse({ ...valid, bet: Number.NaN }).success, false);
    assert.equal(handSchema.safeParse({ ...valid, ev: 1e9 }).success, false);
    assert.equal(handSchema.safeParse({ ...valid, bet: -1 }).success, false);
  });

  it('rejects a missing hand', () => {
    const { playerCards, ...rest } = valid;
    assert.equal(handSchema.safeParse(rest).success, false);
  });

  it('rejects absurdly long card strings', () => {
    assert.equal(handSchema.safeParse({ ...valid, playerCards: 'T,'.repeat(200) }).success, false);
  });
});
