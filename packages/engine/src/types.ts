/**
 * Core domain types for the Blackjack engine.
 *
 * The engine is deliberately free of any UI, storage or framework dependency:
 * every function here is pure and works on plain data.
 */

/** Card ranks. Ten-valued cards are kept apart so a deck tracker can show them individually. */
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K';

export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];

/**
 * Blackjack maths only cares about the *value* of a card, so the 13 ranks collapse
 * into 10 buckets: index 1 = ace, 2..9 = the pip cards, 10 = every ten-valued card.
 * `ValueCounts` is always an array of length 11 where index 0 is unused.
 */
export type ValueCounts = number[];

export type Action = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export const ACTIONS: readonly Action[] = ['hit', 'stand', 'double', 'split', 'surrender'];

/** Which hard totals may be doubled on the first two cards. */
export type DoubleRule = 'any' | '9-11' | '10-11' | 'none';

export type SurrenderRule = 'none' | 'late' | 'early';

export interface Rules {
  /** Number of decks in the shoe, 1..8. */
  decks: number;
  /** true = dealer hits soft 17 (H17), false = dealer stands on all 17 (S17). */
  hitSoft17: boolean;
  /** Payout multiplier for a natural: 1.5 = 3:2, 1.2 = 6:5, 1 = 1:1. */
  blackjackPayout: number;
  doubleRule: DoubleRule;
  /** Doubling allowed on hands created by a split. */
  doubleAfterSplit: boolean;
  surrender: SurrenderRule;
  /** Maximum number of *additional* hands from splitting: 3 => up to 4 hands. */
  maxSplits: number;
  resplitAces: boolean;
  /** Some tables let split aces draw more than one card. */
  hitSplitAces: boolean;
  /**
   * true  = American style: dealer takes a hole card and peeks for blackjack,
   *         so the hand ends immediately when the dealer has a natural.
   * false = European / ENHC: no hole card. A dealer natural collects every chip
   *         the player has put out, including double and split wagers.
   */
  peek: boolean;
  insuranceAllowed: boolean;
  /** Insurance payout, 2 means the standard 2:1. */
  insurancePayout: number;
}

/** Evaluated player or dealer hand. */
export interface HandValue {
  /** Best total that does not bust, or the busted total. */
  total: number;
  /** An ace is currently counted as 11. */
  soft: boolean;
  bust: boolean;
  /** Natural: exactly two cards totalling 21. */
  blackjack: boolean;
  cardCount: number;
}

/** Probability mass over the ways a dealer hand can end. */
export interface DealerOutcomes {
  /** Probabilities of finishing on 17, 18, 19, 20, 21 (naturals excluded). */
  totals: [number, number, number, number, number];
  bust: number;
  /**
   * Probability of a dealer natural. Non-zero only when the natural is still
   * unresolved at decision time, i.e. under ENHC rules.
   */
  blackjack: number;
}

/** Win / push / lose split plus the resulting expected value, in units of the original bet. */
export interface Outcome {
  win: number;
  push: number;
  lose: number;
  ev: number;
}

/**
 * Why an action is off the table. These are codes rather than sentences: the engine
 * has no language, and the interface turns them into text the user can read.
 */
export type UnavailableReason =
  | 'needs-two-cards'
  | 'total-not-doubleable'
  | 'no-double-after-split'
  | 'needs-pair'
  | 'split-limit-reached'
  | 'split-unavailable'
  | 'no-surrender'
  | 'no-surrender-after-split'
  | 'hand-resolved'
  | 'no-decision';

export interface ActionOutcome extends Outcome {
  action: Action;
  available: boolean;
  unavailableReason?: UnavailableReason;
}

/** Verbal reading of what the count says about the remaining shoe. */
export type CountAssessment =
  | 'very-ten-rich'
  | 'ten-rich'
  | 'neutral'
  | 'small-card-rich'
  | 'very-small-card-rich'
  | 'unbalanced-at-pivot'
  | 'unbalanced-near-pivot'
  | 'unbalanced-below-pivot';

export type CalculationMethod = 'exact' | 'simulation';

export interface CountingReading {
  system: string;
  runningCount: number;
  /** Null for unbalanced systems, where a true count is not meaningful. */
  trueCount: number | null;
  balanced: boolean;
  decksRemaining: number;
  assessment: CountAssessment;
}
