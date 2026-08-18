import { RANKS, type Rank, type ValueCounts } from './types.js';

/** Blackjack value of a rank. Aces are returned as 1; softness is handled by the hand evaluator. */
export function rankValue(rank: Rank): number {
  switch (rank) {
    case 'A':
      return 1;
    case 'T':
    case 'J':
    case 'Q':
    case 'K':
      return 10;
    default:
      return Number(rank);
  }
}

export function isRank(value: string): value is Rank {
  return (RANKS as readonly string[]).includes(value);
}

/** Parse "AS", "A", "10", "t" and similar into a rank. Throws on anything unrecognisable. */
export function parseRank(input: string): Rank {
  const raw = input.trim().toUpperCase();
  const normalised = raw === '10' ? 'T' : raw.charAt(0);
  if (!isRank(normalised)) throw new Error(`Unknown card rank: "${input}"`);
  return normalised;
}

export function parseHand(input: string): Rank[] {
  return input
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(parseRank);
}

/** Display label for a rank, using "10" for tens because it reads better on a card face. */
export function rankLabel(rank: Rank): string {
  return rank === 'T' ? '10' : rank;
}

export function cardValues(cards: readonly Rank[]): number[] {
  return cards.map(rankValue);
}

/** Empty value-count array (index 0 unused, 1..10 are the value buckets). */
export function emptyValueCounts(): ValueCounts {
  return new Array<number>(11).fill(0);
}

export function totalCards(counts: ValueCounts): number {
  let sum = 0;
  for (let v = 1; v <= 10; v++) sum += counts[v];
  return sum;
}

/** The ranks that map onto a given value bucket. Bucket 10 covers T, J, Q and K. */
export function ranksForValue(value: number): Rank[] {
  if (value === 10) return ['T', 'J', 'Q', 'K'];
  if (value === 1) return ['A'];
  return [String(value) as Rank];
}
