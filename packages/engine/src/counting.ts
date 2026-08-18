import type { DeckState } from './deck.js';
import { RANKS, type CountAssessment, type CountingReading, type Rank } from './types.js';

export interface CountingSystem {
  id: string;
  name: string;
  description: string;
  values: Record<Rank, number>;
  /** Balanced systems sum to zero over a full deck, so a true count is meaningful. */
  balanced: boolean;
  /** Level of the system — higher means more accurate but harder to keep. */
  level: number;
  /** Whether aces are counted (side-counted systems ignore them in the main count). */
  countsAces: boolean;
}

function values(map: Partial<Record<Rank, number>>): Record<Rank, number> {
  const result = {} as Record<Rank, number>;
  for (const rank of RANKS) result[rank] = map[rank] ?? 0;
  return result;
}

const TENS: Rank[] = ['T', 'J', 'Q', 'K'];

function withTens(map: Partial<Record<Rank, number>>, tenValue: number): Record<Rank, number> {
  const full = { ...map };
  for (const ten of TENS) full[ten] = tenValue;
  return values(full);
}

export const COUNTING_SYSTEMS: CountingSystem[] = [
  {
    id: 'hi-lo',
    name: 'Hi-Lo',
    description: 'The standard level-1 balanced count. Easiest to keep, and accurate enough for betting.',
    values: withTens({ A: -1, '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 0, '8': 0, '9': 0 }, -1),
    balanced: true,
    level: 1,
    countsAces: true,
  },
  {
    id: 'ko',
    name: 'KO (Knock-Out)',
    description: 'Unbalanced level-1 count. No true-count division needed — you read the running count directly.',
    values: withTens({ A: -1, '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 1, '8': 0, '9': 0 }, -1),
    balanced: false,
    level: 1,
    countsAces: true,
  },
  {
    id: 'zen',
    name: 'Zen Count',
    description: 'Level-2 balanced count. More accurate on both betting and playing decisions.',
    values: withTens({ A: -1, '2': 1, '3': 1, '4': 2, '5': 2, '6': 2, '7': 1, '8': 0, '9': 0 }, -2),
    balanced: true,
    level: 2,
    countsAces: true,
  },
  {
    id: 'omega-ii',
    name: 'Omega II',
    description: 'Level-2 balanced count that ignores aces in the main count.',
    values: withTens({ A: 0, '2': 1, '3': 1, '4': 2, '5': 2, '6': 2, '7': 1, '8': 0, '9': -1 }, -2),
    balanced: true,
    level: 2,
    countsAces: false,
  },
  {
    id: 'hi-opt-i',
    name: 'Hi-Opt I',
    description: 'Level-1 balanced count tuned for playing decisions; usually paired with an ace side count.',
    values: withTens({ A: 0, '2': 0, '3': 1, '4': 1, '5': 1, '6': 1, '7': 0, '8': 0, '9': 0 }, -1),
    balanced: true,
    level: 1,
    countsAces: false,
  },
];

export function getSystem(id: string, custom?: Record<Rank, number>): CountingSystem {
  if (id === 'custom') {
    const customValues = custom ?? values({});
    let sum = 0;
    for (const rank of RANKS) sum += customValues[rank] * 4;
    return {
      id: 'custom',
      name: 'Custom',
      description: 'Your own tag values.',
      values: customValues,
      balanced: Math.abs(sum) < 1e-9,
      level: Math.max(1, ...RANKS.map((r) => Math.abs(customValues[r]))),
      countsAces: customValues.A !== 0,
    };
  }
  const found = COUNTING_SYSTEMS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown counting system: ${id}`);
  return found;
}

/** Initial running count. Unbalanced systems start below zero so the pivot lands on zero-ish. */
export function initialRunningCount(system: CountingSystem, decks: number): number {
  if (system.balanced) return 0;
  if (system.id === 'ko') return 4 - 4 * decks;
  return 0;
}

export function runningCountOf(system: CountingSystem, seen: readonly Rank[], decks: number): number {
  let count = initialRunningCount(system, decks);
  for (const rank of seen) count += system.values[rank];
  return count;
}

/** Derive the running count from what is *missing* from the shoe rather than a card list. */
export function runningCountFromDeck(system: CountingSystem, deck: DeckState): number {
  let count = initialRunningCount(system, deck.decks);
  for (const rank of RANKS) {
    const dealt = 4 * deck.decks - deck.counts[rank];
    count += dealt * system.values[rank];
  }
  return count;
}

function assess(trueCount: number | null, runningCount: number, system: CountingSystem): CountAssessment {
  if (!system.balanced) {
    const pivot = 4;
    if (runningCount >= pivot) return 'unbalanced-at-pivot';
    if (runningCount >= pivot - 4) return 'unbalanced-near-pivot';
    return 'unbalanced-below-pivot';
  }
  const tc = trueCount ?? 0;
  if (tc >= 4) return 'very-ten-rich';
  if (tc >= 2) return 'ten-rich';
  if (tc > -1) return 'neutral';
  if (tc > -3) return 'small-card-rich';
  return 'very-small-card-rich';
}

export function readCount(system: CountingSystem, deck: DeckState): CountingReading {
  const runningCount = runningCountFromDeck(system, deck);
  const decksRemaining = Math.max(deck.decksRemaining, 1 / 52);
  const trueCount = system.balanced ? runningCount / decksRemaining : null;
  return {
    system: system.name,
    runningCount,
    trueCount,
    balanced: system.balanced,
    decksRemaining: deck.decksRemaining,
    assessment: assess(trueCount, runningCount, system),
  };
}

/**
 * Rough player advantage implied by the count, in fractions of a bet.
 *
 * Hi-Lo moves the edge by about half a percent per true count; this is the standard
 * linear approximation used for bet sizing, not an exact figure for a specific table.
 */
export function edgeFromTrueCount(trueCount: number, baseHouseEdge: number): number {
  return -baseHouseEdge + 0.005 * trueCount;
}
