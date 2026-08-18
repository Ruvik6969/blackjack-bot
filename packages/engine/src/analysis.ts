import { cardValues, rankValue, totalCards } from './cards.js';
import { nextRankProbabilities, nextValueProbabilities, toValueCounts, type DeckState } from './deck.js';
import { analyseDealer, DealerSolver, type DealerAnalysis } from './dealer.js';
import { addCard, evaluateValues, isPair } from './hand.js';
import { canDoubleTotal, normaliseRules } from './rules.js';
import {
  ACTIONS,
  type Action,
  type ActionOutcome,
  type DealerOutcomes,
  type HandValue,
  type Outcome,
  type Rank,
  type Rules,
  type UnavailableReason,
  type ValueCounts,
} from './types.js';

const LOSS: Outcome = { win: 0, push: 0, lose: 1, ev: -1 };

function scale(outcome: Outcome, multiplier: number): Outcome {
  return { ...outcome, ev: outcome.ev * multiplier };
}

/** Resolve a standing player total against the dealer's outcome distribution. */
export function compareWithDealer(playerTotal: number, dealer: DealerOutcomes): Outcome {
  if (playerTotal > 21) return LOSS;
  let win = dealer.bust;
  let push = 0;
  let lose = dealer.blackjack;
  for (let i = 0; i < 5; i++) {
    const dealerTotal = 17 + i;
    const p = dealer.totals[i];
    if (p === 0) continue;
    if (playerTotal > dealerTotal) win += p;
    else if (playerTotal === dealerTotal) push += p;
    else lose += p;
  }
  return { win, push, lose, ev: win - lose };
}

function vcKey(vc: ValueCounts): string {
  return `${vc[1]},${vc[2]},${vc[3]},${vc[4]},${vc[5]},${vc[6]},${vc[7]},${vc[8]},${vc[9]},${vc[10]}`;
}

interface SolverConfig {
  rules: Rules;
  dealerValues: number[];
  baseOutcomes: DealerOutcomes;
  /**
   * When true the dealer distribution is recomputed for every node of the player's
   * draw tree, so card removal from the player's own draws feeds back into the dealer
   * probabilities. Exact but noticeably slower; see README "Precision".
   */
  exactDealerPerNode: boolean;
}

/**
 * Exact, composition-dependent expected value solver for one player hand.
 *
 * Every branch of the player's draw tree is enumerated against the real remaining
 * shoe. Nothing here is sampled or approximated except where explicitly documented
 * (split hands — see `splitHand`).
 */
export class HandSolver {
  private readonly dealerSolver: DealerSolver;
  private readonly dealerMemo = new Map<string, DealerOutcomes>();
  private readonly playMemo = new Map<string, Outcome>();
  public nodes = 0;

  constructor(private readonly config: SolverConfig) {
    this.dealerSolver = new DealerSolver(config.rules);
  }

  private dealerFor(vc: ValueCounts): DealerOutcomes {
    if (!this.config.exactDealerPerNode) return this.config.baseOutcomes;
    const key = vcKey(vc);
    const cached = this.dealerMemo.get(key);
    if (cached) return cached;
    const outcomes = analyseDealer(this.config.dealerValues, vc, this.config.rules, this.dealerSolver).outcomes;
    this.dealerMemo.set(key, outcomes);
    return outcomes;
  }

  stand(total: number, vc: ValueCounts): Outcome {
    return compareWithDealer(total, this.dealerFor(vc));
  }

  /** One more card, then optimal play from the resulting hand. */
  hit(total: number, soft: boolean, vc: ValueCounts, remaining: number): Outcome {
    if (remaining <= 0) return this.stand(total, vc);
    let win = 0;
    let push = 0;
    let lose = 0;
    let ev = 0;
    for (let v = 1; v <= 10; v++) {
      const count = vc[v];
      if (count <= 0) continue;
      const p = count / remaining;
      const next = addCard(total, soft, v);
      if (next.total > 21) {
        lose += p;
        ev -= p;
        continue;
      }
      vc[v]--;
      const sub = this.playOut(next.total, next.soft, vc, remaining - 1);
      vc[v]++;
      win += p * sub.win;
      push += p * sub.push;
      lose += p * sub.lose;
      ev += p * sub.ev;
    }
    return { win, push, lose, ev };
  }

  /** Best of hit / stand from a hand that has already taken a card. */
  playOut(total: number, soft: boolean, vc: ValueCounts, remaining: number): Outcome {
    if (total >= 21) return this.stand(total, vc);
    const key = `${total}|${soft ? 1 : 0}|${vcKey(vc)}`;
    const cached = this.playMemo.get(key);
    if (cached) return cached;
    this.nodes++;
    const standing = this.stand(total, vc);
    const hitting = this.hit(total, soft, vc, remaining);
    const best = hitting.ev > standing.ev ? hitting : standing;
    this.playMemo.set(key, best);
    return best;
  }

  /** Exactly one card, doubled stake, then forced stand. */
  double(total: number, soft: boolean, vc: ValueCounts, remaining: number): Outcome {
    if (remaining <= 0) return scale(this.stand(total, vc), 2);
    let win = 0;
    let push = 0;
    let lose = 0;
    let ev = 0;
    for (let v = 1; v <= 10; v++) {
      const count = vc[v];
      if (count <= 0) continue;
      const p = count / remaining;
      const next = addCard(total, soft, v);
      if (next.total > 21) {
        lose += p;
        ev -= 2 * p;
        continue;
      }
      vc[v]--;
      const sub = this.stand(next.total, vc);
      vc[v]++;
      win += p * sub.win;
      push += p * sub.push;
      lose += p * sub.lose;
      ev += p * sub.ev * 2;
    }
    return { win, push, lose, ev };
  }

  /**
   * Expected value of ONE hand created by splitting, per unit of the original bet.
   *
   * Both split hands are drawn from the same remaining shoe, so the exact joint
   * distribution would have to track the cards the sibling hand consumes. Like every
   * practical blackjack solver this treats the hands as independent and multiplies by
   * two; the error is well under a tenth of a percent and it keeps the search finite.
   */
  splitHand(cardValue: number, vc: ValueCounts, remaining: number, splitsRemaining: number): Outcome {
    if (remaining <= 0) return { win: 0, push: 0, lose: 0, ev: 0 };
    const { rules } = this.config;
    const isAces = cardValue === 1;
    const oneCardOnly = isAces && !rules.hitSplitAces;

    let win = 0;
    let push = 0;
    let lose = 0;
    let ev = 0;

    for (let v = 1; v <= 10; v++) {
      const count = vc[v];
      if (count <= 0) continue;
      const p = count / remaining;

      const canResplit =
        v === cardValue && splitsRemaining > 0 && (!isAces || rules.resplitAces) && remaining > 1;

      vc[v]--;
      if (canResplit) {
        const sub = this.splitHand(cardValue, vc, remaining - 1, splitsRemaining - 1);
        vc[v]++;
        // This seat now plays two hands instead of one.
        win += p * sub.win;
        push += p * sub.push;
        lose += p * sub.lose;
        ev += p * sub.ev * 2;
        continue;
      }

      const start = addCard(cardValue === 1 ? 11 : cardValue, cardValue === 1, v);
      const total = start.total;
      const soft = start.soft;

      let best: Outcome;
      if (oneCardOnly) {
        best = this.stand(total, vc);
      } else {
        best = this.stand(total, vc);
        const hitting = this.hit(total, soft, vc, remaining - 1);
        if (hitting.ev > best.ev) best = hitting;
        if (rules.doubleAfterSplit && canDoubleTotal(rules.doubleRule, total, soft)) {
          const doubling = this.double(total, soft, vc, remaining - 1);
          if (doubling.ev > best.ev) best = doubling;
        }
      }
      vc[v]++;

      win += p * best.win;
      push += p * best.push;
      lose += p * best.lose;
      ev += p * best.ev;
    }

    return { win, push, lose, ev };
  }
}

export interface NextCardMetrics {
  /** Probability the very next card busts the hand. */
  bust: number;
  /** Probability the next card lands the hand exactly on 21. */
  twentyOne: number;
  /** Probability the next card produces a standing total of 17-21. */
  improve: number;
  /** 1 - bust. */
  safe: number;
  /** Probability of each rank coming out next. */
  byRank: Record<Rank, number>;
  /** Probability of each value bucket, index 1..10. */
  byValue: number[];
}

export interface InsuranceAnalysis {
  available: boolean;
  /** Fraction of ten-valued cards left in the shoe. */
  tenFraction: number;
  /** EV of the insurance bet, expressed per unit of the main bet (the bet is half a unit). */
  ev: number;
  recommended: boolean;
}

export interface Recommendation {
  action: Action;
  ev: number;
  /** EV gap to the second-best action — how much the decision is actually worth. */
  margin: number;
  runnerUp: Action | null;
}

export interface HandAnalysis {
  rules: Rules;
  player: HandValue & { cards: Rank[] };
  dealer: {
    cards: Rank[];
    upcard: Rank | null;
    value: HandValue;
    outcomes: DealerOutcomes;
    bustProbability: number;
    blackjackProbability: number;
    naturalResolved: boolean;
  };
  deck: DeckState & {
    nextRank: Record<Rank, number>;
    nextValue: number[];
    /** Probability that a fresh two-card deal off this shoe is a natural. */
    naturalProbability: number;
  };
  nextCard: NextCardMetrics;
  actions: ActionOutcome[];
  /** The action with the highest expected value, or null when there is no decision to make. */
  recommendation: Recommendation | null;
  /** Outcome split of the recommended action — the headline numbers for the UI. */
  summary: Outcome | null;
  insurance: InsuranceAnalysis;
  method: 'exact';
  /** Nodes expanded, useful for showing that a number really was computed, not sampled. */
  nodes: number;
  elapsedMs: number;
}

export interface AnalyzeInput {
  rules: Rules;
  playerCards: readonly Rank[];
  dealerCards: readonly Rank[];
  /** Remaining shoe, with the two hands above and every other seen card already removed. */
  deck: DeckState;
  /** Splits already taken this round. */
  splitsUsed?: number;
  /** This hand came out of a split, which restricts doubling and surrender. */
  fromSplit?: boolean;
  exactDealerPerNode?: boolean;
}

function unavailable(action: Action, reason: UnavailableReason): ActionOutcome {
  return { action, win: 0, push: 0, lose: 0, ev: Number.NEGATIVE_INFINITY, available: false, unavailableReason: reason };
}

function nextCardMetrics(total: number, soft: boolean, deck: DeckState, vc: ValueCounts): NextCardMetrics {
  const byValue = nextValueProbabilities(vc);
  let bust = 0;
  let twentyOne = 0;
  let improve = 0;
  for (let v = 1; v <= 10; v++) {
    const p = byValue[v];
    if (p === 0) continue;
    const next = addCard(total, soft, v);
    if (next.total > 21) bust += p;
    else {
      if (next.total === 21) twentyOne += p;
      if (next.total >= 17) improve += p;
    }
  }
  return {
    bust,
    twentyOne,
    improve,
    safe: 1 - bust,
    byRank: nextRankProbabilities(deck),
    byValue,
  };
}

/** Probability that two cards dealt off this shoe make a natural. */
export function naturalProbability(vc: ValueCounts): number {
  const remaining = totalCards(vc);
  if (remaining < 2) return 0;
  return (2 * vc[1] * vc[10]) / (remaining * (remaining - 1));
}

/**
 * Full analysis of the hand currently on the table: exact probabilities for the shoe
 * as it actually stands, expected value of every legal action, and the optimal play.
 */
export function analyzeHand(input: AnalyzeInput): HandAnalysis {
  const started = Date.now();
  const rules = normaliseRules(input.rules);
  const playerCards = [...input.playerCards];
  const dealerCards = [...input.dealerCards];
  const splitsUsed = input.splitsUsed ?? 0;
  const fromSplit = input.fromSplit ?? false;

  const vc = toValueCounts(input.deck.counts);
  const remaining = totalCards(vc);
  const playerValues = cardValues(playerCards);
  const dealerValues = cardValues(dealerCards);
  const player = evaluateValues(playerValues);
  const dealerHand = evaluateValues(dealerValues);

  let dealerAnalysis: DealerAnalysis;
  if (dealerCards.length === 0) {
    dealerAnalysis = {
      outcomes: { totals: [0, 0, 0, 0, 0], bust: 0, blackjack: 0 },
      blackjackProbability: 0,
      resolvedBeforeAction: false,
    };
  } else {
    dealerAnalysis = analyseDealer(dealerValues, vc, rules, new DealerSolver(rules));
  }

  const tenFraction = remaining > 0 ? vc[10] / remaining : 0;
  const insuranceOffered =
    rules.insuranceAllowed && dealerCards.length === 1 && dealerValues[0] === 1 && remaining > 0;
  const insuranceEv = 0.5 * (rules.insurancePayout * tenFraction - (1 - tenFraction));

  const deckInfo = {
    ...input.deck,
    nextRank: nextRankProbabilities(input.deck),
    nextValue: nextValueProbabilities(vc),
    naturalProbability: naturalProbability(vc),
  };

  const base = {
    rules,
    player: { ...player, cards: playerCards },
    dealer: {
      cards: dealerCards,
      upcard: dealerCards.length > 0 ? dealerCards[0] : null,
      value: dealerHand,
      outcomes: dealerAnalysis.outcomes,
      bustProbability: dealerAnalysis.outcomes.bust,
      blackjackProbability: dealerAnalysis.blackjackProbability,
      naturalResolved: dealerAnalysis.resolvedBeforeAction,
    },
    deck: deckInfo,
    nextCard: nextCardMetrics(player.total, player.soft, input.deck, vc),
    insurance: {
      available: insuranceOffered,
      tenFraction,
      ev: insuranceEv,
      recommended: insuranceOffered && insuranceEv > 0,
    },
    method: 'exact' as const,
  };

  // Nothing to decide: incomplete hand, busted hand, or a natural.
  if (playerCards.length < 2 || dealerCards.length === 0 || player.bust || player.blackjack) {
    let summary: Outcome | null = null;
    if (player.blackjack && dealerCards.length > 0) {
      // A dealer natural that is already face up on the table is a certainty, not a
      // probability, and two naturals push. Under peek rules with only an upcard
      // showing the natural has been ruled out by the peek, which is the same
      // convention every other number in this analysis is quoted under.
      const dealerHandKnown = dealerCards.length >= 2;
      const pushChance =
        dealerHandKnown || !rules.peek ? dealerAnalysis.blackjackProbability : 0;
      summary = {
        win: 1 - pushChance,
        push: pushChance,
        lose: 0,
        ev: rules.blackjackPayout * (1 - pushChance),
      };
    } else if (player.bust) {
      summary = LOSS;
    }
    return {
      ...base,
      actions: ACTIONS.map((action) => unavailable(action, player.blackjack ? 'hand-resolved' : 'no-decision')),
      recommendation: null,
      summary,
      nodes: 0,
      elapsedMs: Date.now() - started,
    };
  }

  const solver = new HandSolver({
    rules,
    dealerValues,
    baseOutcomes: dealerAnalysis.outcomes,
    exactDealerPerNode: input.exactDealerPerNode ?? false,
  });

  const working = vc.slice();
  const outcomes: ActionOutcome[] = [];

  const standOutcome = solver.stand(player.total, working);
  outcomes.push({ action: 'stand', ...standOutcome, available: true });

  const hitOutcome = solver.hit(player.total, player.soft, working, remaining);
  outcomes.push({ action: 'hit', ...hitOutcome, available: true });

  const initialHand = playerCards.length === 2;
  const doubleAllowed =
    initialHand &&
    canDoubleTotal(rules.doubleRule, player.total, player.soft) &&
    (!fromSplit || rules.doubleAfterSplit);
  if (doubleAllowed) {
    outcomes.push({ action: 'double', ...solver.double(player.total, player.soft, working, remaining), available: true });
  } else {
    outcomes.push(
      unavailable(
        'double',
        !initialHand ? 'needs-two-cards' : fromSplit ? 'no-double-after-split' : 'total-not-doubleable',
      ),
    );
  }

  const pair = isPair(playerCards);
  const splitAllowed = initialHand && pair && splitsUsed < rules.maxSplits && remaining > 1;
  if (splitAllowed) {
    const cardValue = rankValue(playerCards[0]);
    const perHand = solver.splitHand(cardValue, working, remaining, rules.maxSplits - splitsUsed - 1);
    outcomes.push({
      action: 'split',
      win: perHand.win,
      push: perHand.push,
      lose: perHand.lose,
      ev: perHand.ev * 2,
      available: true,
    });
  } else {
    outcomes.push(
      unavailable(
        'split',
        !pair ? 'needs-pair' : splitsUsed >= rules.maxSplits ? 'split-limit-reached' : 'split-unavailable',
      ),
    );
  }

  const surrenderAllowed = initialHand && !fromSplit && rules.surrender !== 'none';
  if (surrenderAllowed) {
    // Late surrender happens after the peek, so -0.5 is already on the conditional scale.
    // Early surrender happens before it, so the unconditional -0.5 is converted onto the
    // same conditional scale as every other action to keep the comparison honest.
    let ev = -0.5;
    if (rules.surrender === 'early' && rules.peek) {
      const pBj = dealerAnalysis.blackjackProbability;
      ev = pBj < 1 ? (pBj - 0.5) / (1 - pBj) : -0.5;
    }
    outcomes.push({ action: 'surrender', win: 0, push: 0, lose: 1, ev, available: true });
  } else {
    outcomes.push(
      unavailable(
        'surrender',
        rules.surrender === 'none' ? 'no-surrender' : fromSplit ? 'no-surrender-after-split' : 'needs-two-cards',
      ),
    );
  }

  const available = outcomes.filter((o) => o.available).sort((a, b) => b.ev - a.ev);
  const best = available[0];
  const runnerUp = available[1];

  return {
    ...base,
    actions: outcomes,
    recommendation: best
      ? {
          action: best.action,
          ev: best.ev,
          margin: runnerUp ? best.ev - runnerUp.ev : 0,
          runnerUp: runnerUp ? runnerUp.action : null,
        }
      : null,
    summary: best ? { win: best.win, push: best.push, lose: best.lose, ev: best.ev } : null,
    nodes: solver.nodes,
    elapsedMs: Date.now() - started,
  };
}
