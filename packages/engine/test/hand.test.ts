import { describe, expect, it } from 'vitest';
import { addCard, describeHand, evaluateHand, evaluateValues, isPair } from '../src/hand.js';
import { parseHand, parseRank, rankValue } from '../src/cards.js';

describe('card values', () => {
  it('maps every rank to its blackjack value', () => {
    expect(rankValue('A')).toBe(1);
    expect(rankValue('2')).toBe(2);
    expect(rankValue('9')).toBe(9);
    expect(rankValue('T')).toBe(10);
    expect(rankValue('J')).toBe(10);
    expect(rankValue('Q')).toBe(10);
    expect(rankValue('K')).toBe(10);
  });

  it('parses user input in the forms a person would type', () => {
    expect(parseRank('10')).toBe('T');
    expect(parseRank('a')).toBe('A');
    expect(parseRank(' k ')).toBe('K');
    expect(parseHand('A,10')).toEqual(['A', 'T']);
    expect(() => parseRank('Z')).toThrow();
  });
});

describe('hand evaluation', () => {
  it('counts hard totals', () => {
    const hand = evaluateHand(['T', '6']);
    expect(hand.total).toBe(16);
    expect(hand.soft).toBe(false);
    expect(hand.bust).toBe(false);
  });

  it('counts one ace as eleven while it fits', () => {
    const hand = evaluateHand(['A', '6']);
    expect(hand.total).toBe(17);
    expect(hand.soft).toBe(true);
  });

  it('demotes the ace when eleven would bust', () => {
    const hand = evaluateHand(['A', '6', 'T']);
    expect(hand.total).toBe(17);
    expect(hand.soft).toBe(false);
  });

  it('never counts two aces as eleven each', () => {
    expect(evaluateHand(['A', 'A']).total).toBe(12);
    expect(evaluateHand(['A', 'A']).soft).toBe(true);
    expect(evaluateHand(['A', 'A', 'A']).total).toBe(13);
    expect(evaluateHand(['A', 'A', 'A', 'A']).total).toBe(14);
  });

  it('recognises a natural only on exactly two cards', () => {
    expect(evaluateHand(['A', 'K']).blackjack).toBe(true);
    expect(evaluateHand(['A', 'T']).blackjack).toBe(true);
    expect(evaluateHand(['7', '7', '7']).blackjack).toBe(false);
    expect(evaluateHand(['7', '7', '7']).total).toBe(21);
  });

  it('detects a bust', () => {
    const hand = evaluateHand(['T', '9', '5']);
    expect(hand.total).toBe(24);
    expect(hand.bust).toBe(true);
  });

  it('handles the five card soft edge case', () => {
    // A,A,A,A,7 -> one ace as 11, rest as 1 = 11+1+1+1+7 = 21
    expect(evaluateHand(['A', 'A', 'A', 'A', '7']).total).toBe(21);
  });

  it('describes hands for display', () => {
    expect(describeHand(evaluateHand(['A', 'K']))).toBe('Blackjack');
    expect(describeHand(evaluateHand(['A', '7']))).toBe('Soft 18');
    expect(describeHand(evaluateHand(['T', '7']))).toBe('Hard 17');
    expect(describeHand(evaluateHand(['T', '7', '9']))).toBe('Bust 26');
  });
});

describe('incremental card addition', () => {
  it('matches full evaluation on every path', () => {
    const sequences: number[][] = [
      [1, 1, 9],
      [1, 10],
      [5, 5, 1],
      [10, 6, 10],
      [1, 5, 5, 5],
      [2, 3, 4, 5, 6],
    ];
    for (const values of sequences) {
      let state = { total: 0, soft: false };
      for (const value of values) state = addCard(state.total, state.soft, value);
      const direct = evaluateValues(values);
      expect(state.total).toBe(direct.total);
      expect(state.soft).toBe(direct.soft && !direct.bust);
    }
  });
});

describe('pairs', () => {
  it('treats any two ten-valued cards as a splittable pair', () => {
    expect(isPair(['K', 'Q'])).toBe(true);
    expect(isPair(['T', 'T'])).toBe(true);
    expect(isPair(['A', 'A'])).toBe(true);
    expect(isPair(['9', '8'])).toBe(false);
    expect(isPair(['8', '8', '8'])).toBe(false);
  });
});
