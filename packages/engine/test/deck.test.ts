import { describe, expect, it } from 'vitest';
import {
  buildDeck,
  buildShoe,
  deckBias,
  nextRankProbabilities,
  nextValueProbabilities,
  toValueCounts,
} from '../src/deck.js';
import { mulberry32 } from '../src/simulator.js';
import { naturalProbability } from '../src/analysis.js';
import { RANKS } from '../src/types.js';

describe('deck construction', () => {
  it('starts with four of every rank per deck', () => {
    const deck = buildDeck(6);
    expect(deck.remaining).toBe(312);
    expect(deck.totalCards).toBe(312);
    expect(deck.counts.A).toBe(24);
    expect(deck.counts.K).toBe(24);
    expect(deck.decksRemaining).toBe(6);
    expect(deck.penetration).toBe(0);
  });

  it('removes seen cards and tracks penetration', () => {
    const deck = buildDeck(1, ['A', 'K', '5']);
    expect(deck.remaining).toBe(49);
    expect(deck.counts.A).toBe(3);
    expect(deck.counts.K).toBe(3);
    expect(deck.dealt).toBe(3);
    expect(deck.penetration).toBeCloseTo(3 / 52, 10);
    expect(deck.invalid).toEqual([]);
  });

  it('reports cards that cannot physically be removed instead of silently dropping them', () => {
    const deck = buildDeck(1, ['A', 'A', 'A', 'A', 'A']);
    expect(deck.counts.A).toBe(0);
    expect(deck.invalid).toEqual(['A']);
  });
});

describe('value buckets', () => {
  it('collapses the four ten-valued ranks into one bucket', () => {
    const vc = toValueCounts(buildDeck(1).counts);
    expect(vc[10]).toBe(16);
    expect(vc[1]).toBe(4);
    expect(vc[5]).toBe(4);
  });
});

describe('next card probabilities', () => {
  it('is uniform across ranks on a fresh shoe', () => {
    const deck = buildDeck(6);
    const probs = nextRankProbabilities(deck);
    for (const rank of RANKS) expect(probs[rank]).toBeCloseTo(1 / 13, 12);
  });

  it('shifts as cards are removed', () => {
    const deck = buildDeck(1, ['A', 'A', 'A', 'A']);
    const probs = nextRankProbabilities(deck);
    expect(probs.A).toBe(0);
    expect(probs.K).toBeCloseTo(4 / 48, 12);
  });

  it('sums value probabilities to one', () => {
    const vc = toValueCounts(buildDeck(2, ['T', '5', 'A']).counts);
    const probs = nextValueProbabilities(vc);
    const sum = probs.slice(1).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 12);
    expect(probs[10]).toBeCloseTo(31 / 101, 12);
  });
});

describe('natural probability', () => {
  it('matches the closed form for a single deck', () => {
    const vc = toValueCounts(buildDeck(1).counts);
    // 2 * P(ace first) * P(ten second) = 2 * (4/52) * (16/51)
    expect(naturalProbability(vc)).toBeCloseTo((2 * 4 * 16) / (52 * 51), 12);
  });

  it('drops to zero once the aces are gone', () => {
    const vc = toValueCounts(buildDeck(1, ['A', 'A', 'A', 'A']).counts);
    expect(naturalProbability(vc)).toBe(0);
  });
});

describe('deck bias', () => {
  it('reports a fresh shoe as roughly one third tens', () => {
    const bias = deckBias(toValueCounts(buildDeck(6).counts));
    expect(bias.tenFraction).toBeCloseTo(16 / 52, 12);
    expect(bias.aceFraction).toBeCloseTo(4 / 52, 12);
    expect(bias.lowFraction).toBeCloseTo(20 / 52, 12);
  });
});

describe('shuffled shoe', () => {
  it('contains exactly the right cards', () => {
    const shoe = buildShoe(2, mulberry32(7));
    expect(shoe.length).toBe(104);
    const counts = new Map<string, number>();
    for (const rank of shoe) counts.set(rank, (counts.get(rank) ?? 0) + 1);
    for (const rank of RANKS) expect(counts.get(rank)).toBe(8);
  });

  it('is reproducible from a seed', () => {
    expect(buildShoe(1, mulberry32(42))).toEqual(buildShoe(1, mulberry32(42)));
  });
});
