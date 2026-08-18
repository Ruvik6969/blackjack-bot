import { describe, expect, it } from 'vitest';
import { analyseDealer, DealerSolver } from '../src/dealer.js';
import { buildDeck, toValueCounts } from '../src/deck.js';
import { DEFAULT_RULES } from '../src/rules.js';
import type { Rank, Rules } from '../src/types.js';
import { rankValue } from '../src/cards.js';

const S17: Rules = { ...DEFAULT_RULES, decks: 8, hitSoft17: false };
const H17: Rules = { ...DEFAULT_RULES, decks: 8, hitSoft17: true };

function dealerFor(upcard: Rank, rules: Rules) {
  const deck = buildDeck(rules.decks, [upcard]);
  return analyseDealer([rankValue(upcard)], toValueCounts(deck.counts), rules);
}

function totalMass(outcomes: ReturnType<typeof dealerFor>['outcomes']): number {
  return outcomes.totals.reduce((a, b) => a + b, 0) + outcomes.bust + outcomes.blackjack;
}

describe('dealer outcome distribution', () => {
  it('is a probability distribution for every upcard', () => {
    const upcards: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'A'];
    for (const upcard of upcards) {
      expect(totalMass(dealerFor(upcard, S17).outcomes)).toBeCloseTo(1, 10);
      expect(totalMass(dealerFor(upcard, H17).outcomes)).toBeCloseTo(1, 10);
    }
  });

  it('reproduces the published single deck S17 bust probabilities', () => {
    // Reference figures for a single deck with only the upcard removed. They are
    // unconditional, so a dealer natural counts as "did not bust" — the engine reports
    // the post-peek conditional distribution, which is rescaled here to match.
    const single: Rules = { ...DEFAULT_RULES, decks: 1, hitSoft17: false };
    const expected: Record<string, number> = {
      '2': 0.353,
      '3': 0.3756,
      '4': 0.4028,
      '5': 0.4289,
      '6': 0.4208,
      '7': 0.2599,
      '8': 0.2386,
      '9': 0.2334,
      T: 0.2143,
      A: 0.1165,
    };
    for (const [upcard, value] of Object.entries(expected)) {
      const result = dealerFor(upcard as Rank, single);
      const unconditional = result.outcomes.bust * (1 - result.blackjackProbability);
      expect(Math.abs(unconditional - value)).toBeLessThan(0.001);
    }
  });

  it('busts more often with an ace up when the dealer hits soft 17', () => {
    expect(dealerFor('A', H17).outcomes.bust).toBeGreaterThan(dealerFor('A', S17).outcomes.bust);
    expect(dealerFor('6', H17).outcomes.bust).toBeGreaterThan(dealerFor('6', S17).outcomes.bust);
  });

  it('never finishes on a soft 17 when the dealer must hit it', () => {
    // With H17 the dealer cannot stop on 17 holding an ace as eleven, so the total
    // 17 bucket must shrink relative to S17.
    expect(dealerFor('A', H17).outcomes.totals[0]).toBeLessThan(dealerFor('A', S17).outcomes.totals[0]);
  });

  it('excludes the natural under peek rules and reports it separately', () => {
    const ace = dealerFor('A', S17);
    expect(ace.outcomes.blackjack).toBe(0);
    expect(ace.resolvedBeforeAction).toBe(true);
    // 8 decks, ace removed: 128 tens out of 415 cards.
    expect(ace.blackjackProbability).toBeCloseTo(128 / 415, 10);
  });

  it('keeps the natural in the distribution when there is no hole card', () => {
    const enhc: Rules = { ...S17, peek: false };
    const ace = dealerFor('A', enhc);
    expect(ace.outcomes.blackjack).toBeCloseTo(128 / 415, 10);
    expect(ace.resolvedBeforeAction).toBe(false);
    expect(totalMass(ace.outcomes)).toBeCloseTo(1, 10);
  });

  it('resolves a known two card dealer hand without guessing', () => {
    const deck = buildDeck(6, ['T', '6']);
    const result = analyseDealer([10, 6], toValueCounts(deck.counts), S17);
    expect(result.blackjackProbability).toBe(0);
    // Hard 16 must draw, and busts far more often than it stands.
    expect(result.outcomes.bust).toBeGreaterThan(0.6);
  });

  it('reports a dealt natural as certain', () => {
    const deck = buildDeck(6, ['A', 'K']);
    const result = analyseDealer([1, 10], toValueCounts(deck.counts), S17);
    expect(result.outcomes.blackjack).toBe(1);
    expect(result.blackjackProbability).toBe(1);
  });

  it('reacts to a depleted shoe rather than assuming a fresh one', () => {
    // Strip every small card: the dealer can then only bust or make a big total.
    const seen: Rank[] = [];
    for (let i = 0; i < 24; i++) seen.push('2', '3', '4', '5', '6');
    const deck = buildDeck(6, ['6', ...seen]);
    const stripped = analyseDealer([6], toValueCounts(deck.counts), S17);
    const fresh = dealerFor('6', { ...S17, decks: 6 });
    expect(stripped.outcomes.bust).toBeGreaterThan(fresh.outcomes.bust + 0.1);
  });

  it('shares a solver across calls without changing the answer', () => {
    const deck = buildDeck(6, ['T']);
    const vc = toValueCounts(deck.counts);
    const solver = new DealerSolver(S17);
    const first = analyseDealer([10], vc, S17, solver);
    const second = analyseDealer([10], vc, S17, solver);
    expect(second.outcomes.bust).toBeCloseTo(first.outcomes.bust, 12);
  });
});
