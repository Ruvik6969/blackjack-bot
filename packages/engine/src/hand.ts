import { rankValue } from './cards.js';
import type { HandValue, Rank } from './types.js';

/**
 * Evaluate a hand from raw card values.
 * One ace may count as 11 — counting a second as 11 always busts.
 */
export function evaluateValues(values: readonly number[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const v of values) {
    total += v;
    if (v === 1) aces++;
  }
  let soft = false;
  if (aces > 0 && total + 10 <= 21) {
    total += 10;
    soft = true;
  }
  return {
    total,
    soft,
    bust: total > 21,
    blackjack: values.length === 2 && total === 21,
    cardCount: values.length,
  };
}

export function evaluateHand(cards: readonly Rank[]): HandValue {
  return evaluateValues(cards.map(rankValue));
}

/**
 * Apply one drawn card to a running (total, soft) pair.
 * Keeping hands as this pair — rather than as a list of cards — is what makes the
 * exact EV search small enough to run on a phone.
 */
export function addCard(total: number, soft: boolean, value: number): { total: number; soft: boolean } {
  let newTotal = total + value;
  let newSoft = soft;
  if (value === 1 && total + 11 <= 21) {
    newTotal = total + 11;
    newSoft = true;
  }
  if (newTotal > 21 && newSoft) {
    newTotal -= 10;
    newSoft = false;
  }
  return { total: newTotal, soft: newSoft };
}

/** True when the two cards can be split — ten-valued cards of different ranks count as a pair. */
export function isPair(cards: readonly Rank[]): boolean {
  if (cards.length !== 2) return false;
  return rankValue(cards[0]) === rankValue(cards[1]);
}

/** "Hard 16", "Soft 18", "Blackjack", "Bust 23". */
export function describeHand(value: HandValue): string {
  if (value.blackjack) return 'Blackjack';
  if (value.bust) return `Bust ${value.total}`;
  return `${value.soft ? 'Soft' : 'Hard'} ${value.total}`;
}

/**
 * Language-free reading of the same thing. The engine carries no user-facing prose,
 * so the interface pairs this code with the total and writes it out in its own words.
 */
export type HandShape = 'blackjack' | 'bust' | 'soft' | 'hard';

export function handShape(value: HandValue): HandShape {
  if (value.blackjack) return 'blackjack';
  if (value.bust) return 'bust';
  return value.soft ? 'soft' : 'hard';
}
