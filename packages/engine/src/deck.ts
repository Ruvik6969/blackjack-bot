import { emptyValueCounts, rankValue, totalCards } from './cards.js';
import { RANKS, type Rank, type ValueCounts } from './types.js';

export type RankCounts = Record<Rank, number>;

export interface DeckState {
  decks: number;
  /** Cards still unseen, per rank. */
  counts: RankCounts;
  remaining: number;
  totalCards: number;
  /** Cards already seen (dealt or discarded). */
  dealt: number;
  /** Fraction of the shoe already dealt, 0..1 — the usual meaning of "penetration". */
  penetration: number;
  decksRemaining: number;
}

export function fullRankCounts(decks: number): RankCounts {
  const counts = {} as RankCounts;
  for (const rank of RANKS) counts[rank] = 4 * decks;
  return counts;
}

export function emptyRankCounts(): RankCounts {
  const counts = {} as RankCounts;
  for (const rank of RANKS) counts[rank] = 0;
  return counts;
}

/**
 * Build the current shoe state from the number of decks and every card already seen.
 * Cards that cannot be removed (more seen than physically exist) are reported rather
 * than silently ignored, because a wrong deck composition poisons every downstream number.
 */
export function buildDeck(decks: number, seen: readonly Rank[] = []): DeckState & { invalid: Rank[] } {
  const counts = fullRankCounts(decks);
  const invalid: Rank[] = [];
  for (const rank of seen) {
    if (counts[rank] > 0) counts[rank]--;
    else invalid.push(rank);
  }
  return { ...deckStateFromCounts(decks, counts), invalid };
}

export function deckStateFromCounts(decks: number, counts: RankCounts): DeckState {
  const total = 52 * decks;
  let remaining = 0;
  for (const rank of RANKS) remaining += counts[rank];
  const dealt = total - remaining;
  return {
    decks,
    counts,
    remaining,
    totalCards: total,
    dealt,
    penetration: total === 0 ? 0 : dealt / total,
    decksRemaining: remaining / 52,
  };
}

/** Collapse the 13 rank counts into the 10 value buckets the maths uses. */
export function toValueCounts(counts: RankCounts): ValueCounts {
  const vc = emptyValueCounts();
  for (const rank of RANKS) vc[rankValue(rank)] += counts[rank];
  return vc;
}

export function valueCountsRemaining(vc: ValueCounts): number {
  return totalCards(vc);
}

/** Probability of drawing each rank next, given the tracked composition. */
export function nextRankProbabilities(deck: DeckState): Record<Rank, number> {
  const probs = emptyRankCounts();
  if (deck.remaining <= 0) return probs;
  for (const rank of RANKS) probs[rank] = deck.counts[rank] / deck.remaining;
  return probs;
}

/** Probability of drawing each *value* next: index 1..10. */
export function nextValueProbabilities(vc: ValueCounts): number[] {
  const remaining = totalCards(vc);
  const probs = new Array<number>(11).fill(0);
  if (remaining <= 0) return probs;
  for (let v = 1; v <= 10; v++) probs[v] = vc[v] / remaining;
  return probs;
}

/** Remove a card from a value-count array in place, returning false when it is not there. */
export function removeValue(vc: ValueCounts, value: number): boolean {
  if (vc[value] <= 0) return false;
  vc[value]--;
  return true;
}

export function cloneValueCounts(vc: ValueCounts): ValueCounts {
  return vc.slice();
}

/**
 * Build a shuffled shoe as a flat array of ranks — used by the Monte Carlo simulator,
 * where dealing sequentially from a shuffled array is far faster than sampling counts.
 */
export function buildShoe(decks: number, random: () => number): Rank[] {
  const shoe: Rank[] = new Array(52 * decks);
  let i = 0;
  for (let d = 0; d < decks; d++) {
    for (const rank of RANKS) {
      for (let s = 0; s < 4; s++) shoe[i++] = rank;
    }
  }
  // Fisher-Yates
  for (let j = shoe.length - 1; j > 0; j--) {
    const k = Math.floor(random() * (j + 1));
    const tmp = shoe[j];
    shoe[j] = shoe[k];
    shoe[k] = tmp;
  }
  return shoe;
}

/** "Rich"/"poor" reading of the remaining shoe versus a freshly shuffled one. */
export function deckBias(vc: ValueCounts): { tenFraction: number; aceFraction: number; lowFraction: number } {
  const remaining = totalCards(vc);
  if (remaining <= 0) return { tenFraction: 0, aceFraction: 0, lowFraction: 0 };
  let low = 0;
  for (let v = 2; v <= 6; v++) low += vc[v];
  return {
    tenFraction: vc[10] / remaining,
    aceFraction: vc[1] / remaining,
    lowFraction: low / remaining,
  };
}
