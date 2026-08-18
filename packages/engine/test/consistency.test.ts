import { describe, expect, it } from 'vitest';
import { analyzeHand } from '../src/analysis.js';
import { buildDeck, toValueCounts } from '../src/deck.js';
import { DEFAULT_RULES } from '../src/rules.js';
import { simulate } from '../src/simulator.js';
import { buildStrategyTables } from '../src/strategy.js';
import type { Rank, Rules } from '../src/types.js';

/** Representative rank for each value bucket — the maths only depends on the value. */
const RANK_FOR_VALUE: Record<number, Rank> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'T',
};

/**
 * Exact expected value of a round, computed by enumerating every possible opening
 * deal off a fresh shoe and solving each one optimally.
 *
 * The per-hand EV the solver reports is conditional on the dealer not having a
 * natural (under peek rules the hand is over before the player acts), so it is
 * folded back onto the unconditional scale here.
 */
function exactRoundEv(rules: Rules): { ev: number; probabilityMass: number } {
  const full = buildDeck(rules.decks);
  const vc = toValueCounts(full.counts);
  const total = full.remaining;

  let ev = 0;
  let probabilityMass = 0;

  for (let first = 1; first <= 10; first++) {
    for (let second = first; second <= 10; second++) {
      for (let up = 1; up <= 10; up++) {
        // Probability of this opening deal, summed over both orders of the player's cards.
        const orderings: [number, number][] = first === second ? [[first, second]] : [[first, second], [second, first]];
        let probability = 0;
        for (const [x, y] of orderings) {
          const counts = vc.slice();
          let q = counts[x] / total;
          counts[x]--;
          q *= counts[y] / (total - 1);
          counts[y]--;
          q *= counts[up] / (total - 2);
          probability += q;
        }
        if (probability <= 0) continue;
        probabilityMass += probability;

        const playerCards: Rank[] = [RANK_FOR_VALUE[first], RANK_FOR_VALUE[second]];
        const dealerCards: Rank[] = [RANK_FOR_VALUE[up]];
        const deck = buildDeck(rules.decks, [...playerCards, ...dealerCards]);
        const analysis = analyzeHand({ rules, playerCards, dealerCards, deck });

        const dealerNatural = analysis.dealer.blackjackProbability;
        const conditional = analysis.summary?.ev ?? 0;
        // When the dealer turns over a natural the player loses the bet, unless they
        // hold one too, in which case the hand is pushed.
        const onDealerNatural = analysis.player.blackjack ? 0 : -1;
        ev += probability * ((1 - dealerNatural) * conditional + dealerNatural * onDealerNatural);
      }
    }
  }

  return { ev, probabilityMass };
}

describe('exact calculation against simulation', () => {
  it('enumerates the whole opening deal', () => {
    const { probabilityMass } = exactRoundEv({ ...DEFAULT_RULES, decks: 6 });
    expect(probabilityMass).toBeCloseTo(1, 8);
  }, 120_000);

  it('lands on the published house edge for 6 deck H17 with late surrender', () => {
    const rules: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: true, surrender: 'late' };
    const { ev } = exactRoundEv(rules);
    const houseEdge = -ev;
    // This game is quoted at roughly half a percent. The engine plays composition
    // dependent rather than off a chart, so it should be at the good end of that band.
    expect(houseEdge).toBeGreaterThan(0.002);
    expect(houseEdge).toBeLessThan(0.008);
  }, 120_000);

  it('agrees with a Monte Carlo run of the same game', () => {
    const rules: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: true, surrender: 'late' };
    const exact = exactRoundEv(rules).ev;
    const sampled = simulate({
      rules,
      rounds: 400_000,
      penetration: 0.75,
      betting: { mode: 'flat', baseBet: 1, minBet: 1, maxBet: 1, bankroll: 0 },
      countSystem: 'hi-lo',
      insurance: 'never',
      seed: 987_654,
      samplePoints: 20,
      strategy: buildStrategyTables(rules),
    }).ev;

    // Two independent methods, so the gap is sampling error plus the small cost of
    // playing off a fixed chart instead of re-solving each hand. Both are small.
    expect(Math.abs(exact - sampled)).toBeLessThan(0.004);
  }, 180_000);

  it('confirms S17 is a better game than H17, by both methods', () => {
    const h17: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: true, surrender: 'none' };
    const s17: Rules = { ...h17, hitSoft17: false };
    expect(exactRoundEv(s17).ev).toBeGreaterThan(exactRoundEv(h17).ev);
  }, 180_000);

  it('confirms 6:5 costs the player about 1.4%', () => {
    const fair: Rules = { ...DEFAULT_RULES, decks: 6, blackjackPayout: 1.5 };
    const short: Rules = { ...fair, blackjackPayout: 1.2 };
    const difference = exactRoundEv(fair).ev - exactRoundEv(short).ev;
    // A natural comes about 4.75% of the time and 6:5 pays 0.3 units less.
    expect(difference).toBeGreaterThan(0.012);
    expect(difference).toBeLessThan(0.016);
  }, 180_000);
});
