import { analyzeHand } from './analysis.js';
import { buildDeck } from './deck.js';
import { evaluateHand, isPair } from './hand.js';
import { normaliseRules } from './rules.js';
import type { Action, Rank, Rules } from './types.js';

/** Dealer upcards in the conventional chart order. */
export const UPCARDS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'A'];

export interface StrategyCell {
  action: Action;
  ev: number;
  /** What to do instead when the primary action is not permitted (e.g. doubling with 3 cards). */
  fallback: Action;
  /** EV advantage over the runner-up: near zero means the cell is close to a coin flip. */
  margin: number;
}

export interface StrategyRow {
  /** "16", "A,7", "8,8" — the row label. */
  label: string;
  total: number;
  cards: Rank[];
  cells: Record<string, StrategyCell>;
}

export interface StrategyTables {
  rules: Rules;
  hard: StrategyRow[];
  soft: StrategyRow[];
  pairs: StrategyRow[];
  upcards: Rank[];
  method: 'exact';
  generatedAt: number;
  elapsedMs: number;
}

/** A representative two-card hand for a hard total, avoiding accidental pairs. */
function hardCards(total: number): [Rank, Rank] {
  if (total <= 11) return ['2', String(total - 2) as Rank];
  if (total === 20) return ['T', 'T'];
  return ['T', String(total - 10) as Rank];
}

function softCards(total: number): [Rank, Rank] {
  return ['A', String(total - 11) as Rank];
}

function pairCards(rank: Rank): [Rank, Rank] {
  return [rank, rank];
}

function solveCell(playerCards: Rank[], upcard: Rank, rules: Rules, allowSplit: boolean): StrategyCell {
  const deck = buildDeck(rules.decks, [...playerCards, upcard]);
  const analysis = analyzeHand({
    rules,
    playerCards,
    dealerCards: [upcard],
    deck,
    splitsUsed: allowSplit ? 0 : rules.maxSplits,
  });

  const available = analysis.actions.filter((a) => a.available).sort((x, y) => y.ev - x.ev);
  const best = available[0];
  const runnerUp = available[1];
  // The fallback is the best action that is always legal, whatever the hand looks like later.
  const basic = available.filter((a) => a.action === 'hit' || a.action === 'stand')[0];

  return {
    action: best.action,
    ev: best.ev,
    fallback: basic ? basic.action : 'hit',
    margin: runnerUp ? best.ev - runnerUp.ev : 0,
  };
}

export interface BuildProgress {
  done: number;
  total: number;
  section: 'hard' | 'soft' | 'pairs';
}

/**
 * Build the full basic strategy chart directly from the engine for the given rules.
 *
 * Nothing is copied from a published chart: every cell is the highest-EV action found
 * by the exact solver for a fresh shoe of the configured size, so changing the rules
 * genuinely changes the table.
 */
export function buildStrategyTables(
  inputRules: Rules,
  onProgress?: (progress: BuildProgress) => void,
): StrategyTables {
  const started = Date.now();
  const rules = normaliseRules(inputRules);

  const hardTotals: number[] = [];
  for (let t = 5; t <= 20; t++) hardTotals.push(t);
  const softTotals: number[] = [];
  for (let t = 13; t <= 20; t++) softTotals.push(t);
  const pairRanks: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T'];

  const totalCells = (hardTotals.length + softTotals.length + pairRanks.length) * UPCARDS.length;
  let done = 0;

  const buildRows = (
    section: BuildProgress['section'],
    entries: { label: string; cards: [Rank, Rank] }[],
    allowSplit: boolean,
  ): StrategyRow[] =>
    entries.map(({ label, cards }) => {
      const cells: Record<string, StrategyCell> = {};
      for (const upcard of UPCARDS) {
        cells[upcard] = solveCell([...cards], upcard, rules, allowSplit);
        done++;
        onProgress?.({ done, total: totalCells, section });
      }
      return { label, total: evaluateHand(cards).total, cards: [...cards], cells };
    });

  const hard = buildRows(
    'hard',
    hardTotals.map((total) => ({ label: String(total), cards: hardCards(total) })),
    false,
  );
  const soft = buildRows(
    'soft',
    softTotals.map((total) => ({ label: `A,${total - 11}`, cards: softCards(total) })),
    false,
  );
  const pairs = buildRows(
    'pairs',
    pairRanks.map((rank) => ({ label: `${rank === 'T' ? '10' : rank},${rank === 'T' ? '10' : rank}`, cards: pairCards(rank) })),
    true,
  );

  return {
    rules,
    hard,
    soft,
    pairs,
    upcards: [...UPCARDS],
    method: 'exact',
    generatedAt: Date.now(),
    elapsedMs: Date.now() - started,
  };
}

export interface PlayContext {
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

/**
 * Fast chart lookup for an arbitrary hand — used by the simulator, which plays
 * millions of hands and cannot afford to re-solve each one.
 */
export function lookupStrategy(
  tables: StrategyTables,
  playerCards: readonly Rank[],
  upcard: Rank,
  context: PlayContext,
): Action {
  const column = upcard === 'J' || upcard === 'Q' || upcard === 'K' ? 'T' : upcard;
  const hand = evaluateHand(playerCards);

  const resolve = (cell: StrategyCell | undefined): Action => {
    if (!cell) return hand.total >= 17 ? 'stand' : 'hit';
    if (cell.action === 'double' && !context.canDouble) return cell.fallback;
    if (cell.action === 'split' && !context.canSplit) return cell.fallback;
    if (cell.action === 'surrender' && !context.canSurrender) return cell.fallback;
    return cell.action;
  };

  if (context.canSplit && isPair(playerCards)) {
    const rank = playerCards[0];
    const label = rank === 'A' ? 'A,A' : `${rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K' ? '10' : rank},${rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K' ? '10' : rank}`;
    const row = tables.pairs.find((r) => r.label === label);
    if (row) {
      const action = resolve(row.cells[column]);
      if (action === 'split') return 'split';
      // Not a split after all — fall through to the hard/soft chart.
    }
  }

  if (hand.total >= 21) return 'stand';

  if (hand.soft) {
    const row = tables.soft.find((r) => r.total === hand.total);
    if (row) return resolve(row.cells[column]);
    return hand.total >= 19 ? 'stand' : 'hit';
  }

  const row = tables.hard.find((r) => r.total === hand.total);
  if (row) return resolve(row.cells[column]);
  return hand.total >= 17 ? 'stand' : 'hit';
}

/** Single letter used on the chart. */
export function strategyCode(cell: StrategyCell): string {
  switch (cell.action) {
    case 'hit':
      return 'H';
    case 'stand':
      return 'S';
    case 'double':
      return cell.fallback === 'stand' ? 'Ds' : 'D';
    case 'split':
      return 'P';
    case 'surrender':
      return cell.fallback === 'stand' ? 'Rs' : 'R';
  }
}
