import { describe, expect, it } from 'vitest';
import { analyzeHand, compareWithDealer } from '../src/analysis.js';
import { buildDeck } from '../src/deck.js';
import { DEFAULT_RULES } from '../src/rules.js';
import type { Action, Rank, Rules } from '../src/types.js';

const RULES: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: true, surrender: 'late' };

function analyse(player: Rank[], dealer: Rank[], rules: Rules = RULES, extraSeen: Rank[] = []) {
  const deck = buildDeck(rules.decks, [...player, ...dealer, ...extraSeen]);
  return analyzeHand({ rules, playerCards: player, dealerCards: dealer, deck });
}

function evOf(analysis: ReturnType<typeof analyse>, action: Action): number {
  const found = analysis.actions.find((a) => a.action === action);
  if (!found || !found.available) throw new Error(`${action} not available`);
  return found.ev;
}

describe('resolving a hand against the dealer', () => {
  it('splits the outcome correctly', () => {
    const outcome = compareWithDealer(20, {
      totals: [0.1, 0.1, 0.1, 0.2, 0.1],
      bust: 0.4,
      blackjack: 0,
    });
    expect(outcome.win).toBeCloseTo(0.4 + 0.1 + 0.1 + 0.1, 10);
    expect(outcome.push).toBeCloseTo(0.2, 10);
    expect(outcome.lose).toBeCloseTo(0.1, 10);
    expect(outcome.ev).toBeCloseTo(outcome.win - outcome.lose, 10);
  });

  it('always loses a busted hand, whatever the dealer does', () => {
    const outcome = compareWithDealer(23, { totals: [0, 0, 0, 0, 0], bust: 1, blackjack: 0 });
    expect(outcome.lose).toBe(1);
    expect(outcome.ev).toBe(-1);
  });
});

describe('probabilities always form a distribution', () => {
  it('holds for every available action', () => {
    const analysis = analyse(['8', '8'], ['6']);
    for (const action of analysis.actions) {
      if (!action.available || action.action === 'surrender') continue;
      expect(action.win + action.push + action.lose).toBeCloseTo(1, 8);
    }
  });

  it('holds for hitting a stiff hand', () => {
    const analysis = analyse(['T', '6'], ['T']);
    const hit = analysis.actions.find((a) => a.action === 'hit')!;
    expect(hit.win + hit.push + hit.lose).toBeCloseTo(1, 8);
  });
});

describe('the recommended action is the mathematically best one', () => {
  it('stands on a hard 20', () => {
    const analysis = analyse(['T', 'K'], ['6']);
    expect(analysis.recommendation?.action).toBe('stand');
    expect(evOf(analysis, 'stand')).toBeGreaterThan(evOf(analysis, 'hit'));
  });

  it('hits a hard 5', () => {
    const analysis = analyse(['2', '3'], ['T']);
    expect(analysis.recommendation?.action).not.toBe('stand');
    expect(evOf(analysis, 'hit')).toBeGreaterThan(evOf(analysis, 'stand'));
  });

  it('doubles eleven against a small upcard', () => {
    const analysis = analyse(['6', '5'], ['6']);
    expect(analysis.recommendation?.action).toBe('double');
    expect(evOf(analysis, 'double')).toBeGreaterThan(0);
  });

  it('splits aces', () => {
    const analysis = analyse(['A', 'A'], ['6']);
    expect(analysis.recommendation?.action).toBe('split');
  });

  it('never splits tens', () => {
    const analysis = analyse(['T', 'T'], ['6']);
    expect(analysis.recommendation?.action).toBe('stand');
    expect(evOf(analysis, 'stand')).toBeGreaterThan(evOf(analysis, 'split'));
  });

  it('surrenders hard 16 against a ten when the table allows it', () => {
    const analysis = analyse(['T', '6'], ['T']);
    expect(analysis.recommendation?.action).toBe('surrender');
    expect(evOf(analysis, 'surrender')).toBe(-0.5);
    expect(evOf(analysis, 'hit')).toBeLessThan(-0.5);
  });

  it('hits that same hand when surrender is off the table', () => {
    const analysis = analyse(['T', '6'], ['T'], { ...RULES, surrender: 'none' });
    expect(analysis.recommendation?.action).toBe('hit');
  });
});

describe('table rules change the answer', () => {
  it('makes doubling unavailable when the rule forbids it', () => {
    const analysis = analyse(['6', '5'], ['6'], { ...RULES, doubleRule: 'none' });
    const double = analysis.actions.find((a) => a.action === 'double')!;
    expect(double.available).toBe(false);
    expect(double.unavailableReason).toBeTruthy();
    expect(analysis.recommendation?.action).toBe('hit');
  });

  it('only allows doubling 9-11 on a European table', () => {
    const european: Rules = { ...RULES, doubleRule: '9-11' };
    expect(analyse(['6', '5'], ['6'], european).actions.find((a) => a.action === 'double')!.available).toBe(true);
    expect(analyse(['A', '6'], ['5'], european).actions.find((a) => a.action === 'double')!.available).toBe(false);
  });

  it('refuses to split beyond the table limit', () => {
    const deck = buildDeck(6, ['8', '8', '6']);
    const analysis = analyzeHand({
      rules: RULES,
      playerCards: ['8', '8'],
      dealerCards: ['6'],
      deck,
      splitsUsed: RULES.maxSplits,
    });
    expect(analysis.actions.find((a) => a.action === 'split')!.available).toBe(false);
  });

  it('blocks double after split when the table says no', () => {
    const deck = buildDeck(6, ['5', '6', '6']);
    const noDas = analyzeHand({
      rules: { ...RULES, doubleAfterSplit: false },
      playerCards: ['5', '6'],
      dealerCards: ['6'],
      deck,
      fromSplit: true,
    });
    expect(noDas.actions.find((a) => a.action === 'double')!.available).toBe(false);

    const withDas = analyzeHand({
      rules: RULES,
      playerCards: ['5', '6'],
      dealerCards: ['6'],
      deck,
      fromSplit: true,
    });
    expect(withDas.actions.find((a) => a.action === 'double')!.available).toBe(true);
  });
});

describe('naturals', () => {
  it('pays the table rate and leaves no decision to make', () => {
    const analysis = analyse(['A', 'K'], ['9']);
    expect(analysis.player.blackjack).toBe(true);
    expect(analysis.recommendation).toBeNull();
    expect(analysis.summary?.ev).toBeCloseTo(1.5, 10);
    expect(analysis.actions.every((a) => !a.available)).toBe(true);
  });

  it('is worth less at 6:5', () => {
    const analysis = analyse(['A', 'K'], ['9'], { ...RULES, blackjackPayout: 1.2 });
    expect(analysis.summary?.ev).toBeCloseTo(1.2, 10);
  });

  it('can be pushed by the dealer when there is no hole card', () => {
    const analysis = analyse(['A', 'K'], ['A'], { ...RULES, peek: false });
    expect(analysis.summary!.push).toBeGreaterThan(0);
    expect(analysis.summary!.ev).toBeLessThan(1.5);
  });

  it('reports a busted hand as a certain loss', () => {
    const analysis = analyse(['T', '9', '5'], ['6']);
    expect(analysis.player.bust).toBe(true);
    expect(analysis.summary?.ev).toBe(-1);
  });
});

describe('insurance', () => {
  it('is a losing bet on a fresh shoe', () => {
    const analysis = analyse(['T', '8'], ['A']);
    expect(analysis.insurance.available).toBe(true);
    expect(analysis.insurance.ev).toBeLessThan(0);
    expect(analysis.insurance.recommended).toBe(false);
  });

  it('becomes profitable once the shoe is stuffed with tens', () => {
    const seen: Rank[] = [];
    for (let i = 0; i < 24; i++) seen.push('2', '3', '4', '5', '6', '7');
    const analysis = analyse(['T', '8'], ['A'], RULES, seen);
    expect(analysis.insurance.tenFraction).toBeGreaterThan(1 / 3);
    expect(analysis.insurance.ev).toBeGreaterThan(0);
    expect(analysis.insurance.recommended).toBe(true);
  });

  it('is not offered against anything but an ace', () => {
    expect(analyse(['T', '8'], ['T']).insurance.available).toBe(false);
  });
});

describe('composition dependent behaviour', () => {
  it('changes the next card probabilities as cards leave the shoe', () => {
    const fresh = analyse(['T', '6'], ['T']);
    const stripped = analyse(['T', '6'], ['T'], RULES, ['5', '5', '5', '5', '4', '4', '4', '4']);
    expect(stripped.nextCard.bust).toBeGreaterThan(fresh.nextCard.bust);
    expect(stripped.deck.remaining).toBeLessThan(fresh.deck.remaining);
  });

  it('computes bust chance for the next card exactly', () => {
    // Hard 16 in a single deck: any card of 6 or more busts.
    const rules: Rules = { ...RULES, decks: 1 };
    const analysis = analyse(['T', '6'], ['9'], rules);
    // Remaining 49 cards: bust cards are 6,7,8,9,T,J,Q,K minus the ones already out.
    const deck = buildDeck(1, ['T', '6', '9']);
    let bustCards = 0;
    for (const [rank, count] of Object.entries(deck.counts)) {
      const value = rank === 'A' ? 1 : ['T', 'J', 'Q', 'K'].includes(rank) ? 10 : Number(rank);
      if (16 + value > 21) bustCards += count;
    }
    expect(analysis.nextCard.bust).toBeCloseTo(bustCards / 49, 12);
  });

  it('sees a ten-rich shoe as more dangerous to hit', () => {
    const seen: Rank[] = [];
    for (let i = 0; i < 20; i++) seen.push('2', '3', '4');
    const analysis = analyse(['T', '5'], ['T'], RULES, seen);
    expect(analysis.nextCard.bust).toBeGreaterThan(0.6);
  });

  it('reports next card probabilities that sum to one', () => {
    const analysis = analyse(['9', '7'], ['T']);
    const sum = Object.values(analysis.deck.nextRank).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 12);
  });
});

describe('solver precision options', () => {
  it('agrees closely whether or not the dealer is re-solved at every node', () => {
    const deck = buildDeck(6, ['T', '6', '9']);
    const fast = analyzeHand({ rules: RULES, playerCards: ['T', '6'], dealerCards: ['9'], deck });
    const exact = analyzeHand({
      rules: RULES,
      playerCards: ['T', '6'],
      dealerCards: ['9'],
      deck,
      exactDealerPerNode: true,
    });
    const fastHit = fast.actions.find((a) => a.action === 'hit')!.ev;
    const exactHit = exact.actions.find((a) => a.action === 'hit')!.ev;
    expect(Math.abs(fastHit - exactHit)).toBeLessThan(0.005);
  });
});

describe('incomplete input', () => {
  it('produces deck statistics without a recommendation', () => {
    const deck = buildDeck(6, ['T']);
    const analysis = analyzeHand({ rules: RULES, playerCards: ['T'], dealerCards: [], deck });
    expect(analysis.recommendation).toBeNull();
    expect(analysis.deck.remaining).toBe(311);
    expect(analysis.deck.naturalProbability).toBeGreaterThan(0);
  });
});

describe('a player natural', () => {
  it('pushes when the dealer natural is already face up', () => {
    // Both hands are complete and both are naturals: the bet comes back, it is not won.
    const analysis = analyse(['A', 'K'], ['A', 'T']);
    expect(analysis.summary).not.toBeNull();
    expect(analysis.summary!.push).toBe(1);
    expect(analysis.summary!.win).toBe(0);
    expect(analysis.summary!.ev).toBe(0);
  });

  it('is paid in full when the dealer shows two cards that are not a natural', () => {
    const analysis = analyse(['A', 'K'], ['9', '7']);
    expect(analysis.summary!.push).toBe(0);
    expect(analysis.summary!.ev).toBeCloseTo(RULES.blackjackPayout, 10);
  });

  it('is quoted after the peek when only the dealer upcard is known', () => {
    // Under peek rules a dealer natural ends the hand before any decision, so every
    // number in the analysis — this one included — is conditional on it not happening.
    const analysis = analyse(['A', 'K'], ['A']);
    expect(analysis.summary!.push).toBe(0);
    expect(analysis.summary!.ev).toBeCloseTo(RULES.blackjackPayout, 10);
  });

  it('carries the push risk into the number when the dealer has no hole card', () => {
    const enhc: Rules = { ...RULES, peek: false };
    const analysis = analyse(['A', 'K'], ['A'], enhc);
    expect(analysis.summary!.push).toBeGreaterThan(0);
    expect(analysis.summary!.ev).toBeLessThan(enhc.blackjackPayout);
  });
});
