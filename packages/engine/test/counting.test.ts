import { describe, expect, it } from 'vitest';
import {
  COUNTING_SYSTEMS,
  edgeFromTrueCount,
  getSystem,
  initialRunningCount,
  readCount,
  runningCountFromDeck,
  runningCountOf,
} from '../src/counting.js';
import { buildDeck } from '../src/deck.js';
import { RANKS, type Rank } from '../src/types.js';

describe('counting systems', () => {
  it('balances to zero over a full deck where it claims to', () => {
    for (const system of COUNTING_SYSTEMS) {
      let sum = 0;
      for (const rank of RANKS) sum += system.values[rank] * 4;
      expect(sum === 0).toBe(system.balanced);
    }
  });

  it('uses the same tag for every ten-valued rank', () => {
    for (const system of COUNTING_SYSTEMS) {
      expect(system.values.J).toBe(system.values.T);
      expect(system.values.Q).toBe(system.values.T);
      expect(system.values.K).toBe(system.values.T);
    }
  });
});

describe('Hi-Lo', () => {
  const hiLo = getSystem('hi-lo');

  it('adds one for a small card and subtracts one for a big one', () => {
    expect(runningCountOf(hiLo, ['2', '3', '4', '5', '6'], 6)).toBe(5);
    expect(runningCountOf(hiLo, ['T', 'J', 'Q', 'K', 'A'], 6)).toBe(-5);
    expect(runningCountOf(hiLo, ['7', '8', '9'], 6)).toBe(0);
  });

  it('starts a fresh shoe at zero', () => {
    expect(initialRunningCount(hiLo, 6)).toBe(0);
    expect(readCount(hiLo, buildDeck(6)).runningCount).toBe(0);
  });

  it('derives the same running count from the deck as from the card list', () => {
    const seen: Rank[] = ['2', 'T', '5', 'A', '9', '6', 'K'];
    const deck = buildDeck(6, seen);
    expect(runningCountFromDeck(hiLo, deck)).toBe(runningCountOf(hiLo, seen, 6));
  });

  it('divides by the decks remaining to get the true count', () => {
    // Remove a full deck's worth of small cards from a six deck shoe.
    const seen: Rank[] = [];
    for (let i = 0; i < 10; i++) seen.push('2', '3', '4', '5', '6');
    const deck = buildDeck(6, seen);
    const reading = readCount(hiLo, deck);
    expect(reading.runningCount).toBe(50);
    expect(reading.decksRemaining).toBeCloseTo((312 - 50) / 52, 10);
    expect(reading.trueCount).toBeCloseTo(50 / ((312 - 50) / 52), 8);
    expect(reading.assessment).toBe('very-ten-rich');
  });

  it('reads a fresh shoe as neutral and a small-card rich shoe as unfavourable', () => {
    expect(readCount(hiLo, buildDeck(6)).assessment).toBe('neutral');
    const seen: Rank[] = [];
    for (let i = 0; i < 20; i++) seen.push('T', 'J', 'Q', 'K', 'A');
    expect(readCount(hiLo, buildDeck(6, seen)).assessment).toBe('very-small-card-rich');
  });

  it('returns to zero once the whole shoe has been dealt', () => {
    const seen: Rank[] = [];
    for (const rank of RANKS) for (let i = 0; i < 24; i++) seen.push(rank);
    expect(runningCountOf(hiLo, seen, 6)).toBe(0);
  });
});

describe('KO', () => {
  const ko = getSystem('ko');

  it('is unbalanced and starts below zero', () => {
    expect(ko.balanced).toBe(false);
    expect(initialRunningCount(ko, 6)).toBe(-20);
    expect(initialRunningCount(ko, 1)).toBe(0);
    expect(initialRunningCount(ko, 2)).toBe(-4);
  });

  it('offers no true count', () => {
    expect(readCount(ko, buildDeck(6)).trueCount).toBeNull();
  });

  it('counts sevens as small cards, unlike Hi-Lo', () => {
    expect(ko.values['7']).toBe(1);
    expect(getSystem('hi-lo').values['7']).toBe(0);
  });
});

describe('Zen and Omega II', () => {
  it('weight the middle cards more heavily', () => {
    const zen = getSystem('zen');
    expect(zen.values['5']).toBe(2);
    expect(zen.values.T).toBe(-2);
    expect(zen.values.A).toBe(-1);
    expect(zen.level).toBe(2);

    const omega = getSystem('omega-ii');
    expect(omega.values.A).toBe(0);
    expect(omega.values['9']).toBe(-1);
    expect(omega.countsAces).toBe(false);
  });
});

describe('custom systems', () => {
  it('detects whether the user supplied a balanced set of tags', () => {
    const balanced = {} as Record<Rank, number>;
    for (const rank of RANKS) balanced[rank] = 0;
    balanced['2'] = 1;
    balanced.K = -1;
    expect(getSystem('custom', balanced).balanced).toBe(true);

    balanced['3'] = 1;
    expect(getSystem('custom', balanced).balanced).toBe(false);
  });

  it('rejects an unknown system rather than silently using Hi-Lo', () => {
    expect(() => getSystem('not-a-system')).toThrow();
  });
});

describe('edge estimate from the count', () => {
  it('moves by about half a percent per true count', () => {
    expect(edgeFromTrueCount(0, 0.005)).toBeCloseTo(-0.005, 10);
    expect(edgeFromTrueCount(2, 0.005)).toBeCloseTo(0.005, 10);
    expect(edgeFromTrueCount(-2, 0.005)).toBeCloseTo(-0.015, 10);
  });
});
