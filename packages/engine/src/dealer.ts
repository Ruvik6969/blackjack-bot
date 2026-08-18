import { totalCards } from './cards.js';
import { addCard, evaluateValues } from './hand.js';
import type { DealerOutcomes, Rules, ValueCounts } from './types.js';

/**
 * Dealer outcome distribution, computed exactly by enumerating every draw sequence
 * against the *actual* remaining shoe composition (not an infinite-deck approximation).
 *
 * Layout of the internal Float64Array: 0..4 = final totals 17..21, 5 = bust.
 */
const DIST_SIZE = 6;

function distKey(total: number, soft: boolean, vc: ValueCounts): string {
  // vc has a fixed length of 11 with index 0 unused, so a plain join is a stable key.
  return `${total}|${soft ? 1 : 0}|${vc[1]},${vc[2]},${vc[3]},${vc[4]},${vc[5]},${vc[6]},${vc[7]},${vc[8]},${vc[9]},${vc[10]}`;
}

/** Reusable exact solver for "how does the dealer's hand finish from here?". */
export class DealerSolver {
  private readonly memo = new Map<string, Float64Array>();
  public nodes = 0;

  constructor(private readonly rules: Rules) {}

  private standsOn(total: number, soft: boolean): boolean {
    if (total > 21) return true;
    if (total > 17) return true;
    if (total < 17) return false;
    return !(soft && this.rules.hitSoft17);
  }

  /**
   * Distribution of final dealer totals starting from a partial hand.
   * `vc` is mutated during the search and always restored before returning.
   */
  play(total: number, soft: boolean, vc: ValueCounts, remaining: number): Float64Array {
    if (this.standsOn(total, soft) || remaining <= 0) {
      const terminal = new Float64Array(DIST_SIZE);
      const index = total - 17;
      if (total > 21 || index < 0) terminal[5] = 1;
      else terminal[index] = 1;
      return terminal;
    }

    const key = distKey(total, soft, vc);
    const cached = this.memo.get(key);
    if (cached) return cached;

    this.nodes++;
    const dist = new Float64Array(DIST_SIZE);
    for (let v = 1; v <= 10; v++) {
      const count = vc[v];
      if (count <= 0) continue;
      const p = count / remaining;
      const next = addCard(total, soft, v);
      if (next.total > 21) {
        dist[5] += p;
        continue;
      }
      vc[v]--;
      const sub = this.play(next.total, next.soft, vc, remaining - 1);
      vc[v]++;
      for (let i = 0; i < DIST_SIZE; i++) dist[i] += p * sub[i];
    }

    this.memo.set(key, dist);
    return dist;
  }
}

export interface DealerAnalysis {
  /**
   * Outcome distribution used for decision making. Under peek rules this is
   * *conditional on the dealer not having a natural*, because when the dealer does
   * have one the hand is already over and there is no decision left to make.
   */
  outcomes: DealerOutcomes;
  /** Unconditional probability that the dealer holds (or will complete) a natural. */
  blackjackProbability: number;
  /** True when a dealer natural has already been ruled out before the player acts. */
  resolvedBeforeAction: boolean;
}

function toOutcomes(dist: Float64Array, blackjack: number): DealerOutcomes {
  return {
    totals: [dist[0], dist[1], dist[2], dist[3], dist[4]],
    bust: dist[5],
    blackjack,
  };
}

/**
 * Analyse the dealer's position.
 *
 * @param dealerValues card values the dealer is showing (1 = ace, 10 = any ten-valued card)
 * @param vc           remaining shoe composition, with every known card already removed
 */
export function analyseDealer(
  dealerValues: readonly number[],
  vc: ValueCounts,
  rules: Rules,
  solver: DealerSolver = new DealerSolver(rules),
): DealerAnalysis {
  const working = vc.slice();
  const remaining = totalCards(working);

  if (dealerValues.length === 0) {
    throw new Error('analyseDealer requires at least the dealer upcard');
  }

  if (dealerValues.length >= 2) {
    const hand = evaluateValues(dealerValues);
    if (hand.blackjack) {
      return {
        outcomes: { totals: [0, 0, 0, 0, 0], bust: 0, blackjack: 1 },
        blackjackProbability: 1,
        resolvedBeforeAction: true,
      };
    }
    const dist = solver.play(hand.total, hand.soft, working, remaining);
    return {
      outcomes: toOutcomes(dist, 0),
      blackjackProbability: 0,
      resolvedBeforeAction: true,
    };
  }

  const up = dealerValues[0];
  const naturalCompletion = up === 1 ? 10 : up === 10 ? 1 : 0;
  const naturalCards = naturalCompletion === 0 ? 0 : working[naturalCompletion];
  const blackjackProbability = remaining > 0 ? naturalCards / remaining : 0;

  const dist = new Float64Array(DIST_SIZE);
  let naturalMass = 0;

  // Under peek rules the natural is excluded and the remaining mass renormalised.
  const denominator = rules.peek ? remaining - naturalCards : remaining;

  // An ace upcard is a soft eleven, not a hard one.
  const upTotal = up === 1 ? 11 : up;
  const upSoft = up === 1;

  for (let v = 1; v <= 10; v++) {
    const count = working[v];
    if (count <= 0) continue;
    const isNatural = v === naturalCompletion;
    if (isNatural && rules.peek) continue;
    const p = denominator > 0 ? count / denominator : 0;
    if (isNatural) {
      naturalMass += p;
      continue;
    }
    const next = addCard(upTotal, upSoft, v);
    working[v]--;
    const sub = solver.play(next.total, next.soft, working, remaining - 1);
    working[v]++;
    for (let i = 0; i < DIST_SIZE; i++) dist[i] += p * sub[i];
  }

  return {
    outcomes: toOutcomes(dist, naturalMass),
    blackjackProbability,
    resolvedBeforeAction: rules.peek,
  };
}

/** Probability the dealer busts, straight off an outcome distribution. */
export function dealerBustProbability(outcomes: DealerOutcomes): number {
  return outcomes.bust;
}
