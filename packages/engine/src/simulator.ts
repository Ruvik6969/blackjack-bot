import { getSystem } from './counting.js';
import { canDoubleTotal, normaliseRules } from './rules.js';
import { buildStrategyTables, type StrategyTables } from './strategy.js';
import type { Action, Rules } from './types.js';

/** Deterministic, fast PRNG so a run can be reproduced from its seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HIT = 0;
const STAND = 1;
const DOUBLE = 2;
const SPLIT = 3;
const SURRENDER = 4;

const ACTION_CODES: Record<Action, number> = {
  hit: HIT,
  stand: STAND,
  double: DOUBLE,
  split: SPLIT,
  surrender: SURRENDER,
};

/**
 * Strategy tables flattened into typed arrays.
 * The simulator plays millions of hands, so every lookup has to be an array index.
 */
export interface CompiledStrategy {
  hard: Uint8Array;
  hardFallback: Uint8Array;
  soft: Uint8Array;
  softFallback: Uint8Array;
  pair: Uint8Array;
  pairFallback: Uint8Array;
}

/** Dealer upcard value (1..10) to chart column index. */
function upIndex(value: number): number {
  if (value === 1) return 9;
  if (value === 10) return 8;
  return value - 2;
}

export function compileStrategy(tables: StrategyTables): CompiledStrategy {
  const hard = new Uint8Array(22 * 10);
  const hardFallback = new Uint8Array(22 * 10);
  const soft = new Uint8Array(22 * 10);
  const softFallback = new Uint8Array(22 * 10);
  const pair = new Uint8Array(11 * 10);
  const pairFallback = new Uint8Array(11 * 10);

  const columns = tables.upcards;
  const fill = (
    rows: StrategyTables['hard'],
    actions: Uint8Array,
    fallbacks: Uint8Array,
    indexOf: (row: StrategyTables['hard'][number]) => number,
  ) => {
    for (const row of rows) {
      const base = indexOf(row) * 10;
      for (const column of columns) {
        const cell = row.cells[column];
        const value = column === 'A' ? 1 : column === 'T' ? 10 : Number(column);
        const idx = base + upIndex(value);
        actions[idx] = ACTION_CODES[cell.action];
        fallbacks[idx] = ACTION_CODES[cell.fallback];
      }
    }
  };

  fill(tables.hard, hard, hardFallback, (row) => row.total);
  fill(tables.soft, soft, softFallback, (row) => row.total);
  fill(tables.pairs, pair, pairFallback, (row) => (row.cards[0] === 'A' ? 1 : row.cards[0] === 'T' ? 10 : Number(row.cards[0])));

  // Totals outside the charted range: stand on 21, hit anything below 5.
  for (let up = 0; up < 10; up++) {
    hard[21 * 10 + up] = STAND;
    hardFallback[21 * 10 + up] = STAND;
    soft[21 * 10 + up] = STAND;
    softFallback[21 * 10 + up] = STAND;
    for (let total = 2; total <= 4; total++) {
      hard[total * 10 + up] = HIT;
      hardFallback[total * 10 + up] = HIT;
    }
    for (let total = 12; total <= 12; total++) {
      soft[total * 10 + up] = HIT;
      softFallback[total * 10 + up] = HIT;
    }
  }

  return { hard, hardFallback, soft, softFallback, pair, pairFallback };
}

export type SimBettingMode = 'flat' | 'spread' | 'percentage';

export interface SimulationBetting {
  mode: SimBettingMode;
  baseBet: number;
  minBet: number;
  maxBet: number;
  /** Starting bankroll, used for the curve and for percentage betting. */
  bankroll: number;
  /** Fraction of bankroll per hand in percentage mode. */
  percentage?: number;
  /** Units added per true count above 1 in spread mode. */
  unitsPerTrueCount?: number;
}

export interface SimulationConfig {
  rules: Rules;
  /** Number of rounds to deal. Splits make the number of resolved hands slightly larger. */
  rounds: number;
  /** Fraction of the shoe dealt before the cut card, 0.5..0.9. */
  penetration: number;
  betting: SimulationBetting;
  /** Counting system used for bet spreading and the insurance decision. */
  countSystem: string;
  insurance: 'never' | 'count';
  seed: number;
  /** Number of points kept for the bankroll chart. */
  samplePoints: number;
  /** Pre-built tables, so the caller can avoid rebuilding them on every run. */
  strategy?: StrategyTables;
}

export interface SimulationPoint {
  round: number;
  bankroll: number;
}

export interface SimulationResult {
  method: 'simulation';
  rounds: number;
  resolvedHands: number;
  shoes: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  busts: number;
  doubles: number;
  splits: number;
  surrenders: number;
  insuranceTaken: number;
  winRate: number;
  loseRate: number;
  pushRate: number;
  blackjackRate: number;
  bustRate: number;
  net: number;
  /** Sum of the initial bets — the conventional denominator for house edge. */
  initialWagered: number;
  /** Everything actually put on the felt, including doubles, splits and insurance. */
  totalAction: number;
  /** Net divided by the initial amount wagered. */
  ev: number;
  houseEdge: number;
  rtp: number;
  finalBankroll: number;
  maxBankroll: number;
  minBankroll: number;
  maxDrawdown: number;
  /** Standard deviation of the per-round result, in units of the round's opening bet. */
  standardDeviation: number;
  variance: number;
  curve: SimulationPoint[];
  elapsedMs: number;
  seed: number;
}

interface HandSlot {
  cards: number[];
  bet: number;
  fromSplit: boolean;
  aceSplit: boolean;
  doubled: boolean;
  surrendered: boolean;
}

function handTotal(cards: number[]): { total: number; soft: boolean } {
  let total = 0;
  let ace = false;
  for (let i = 0; i < cards.length; i++) {
    const v = cards[i];
    total += v;
    if (v === 1) ace = true;
  }
  if (ace && total + 10 <= 21) return { total: total + 10, soft: true };
  return { total, soft: false };
}

function buildValueShoe(decks: number, random: () => number): Int8Array {
  const size = 52 * decks;
  const shoe = new Int8Array(size);
  let i = 0;
  for (let d = 0; d < decks; d++) {
    for (let v = 1; v <= 9; v++) {
      for (let s = 0; s < 4; s++) shoe[i++] = v;
    }
    for (let s = 0; s < 16; s++) shoe[i++] = 10;
  }
  for (let j = size - 1; j > 0; j--) {
    const k = (random() * (j + 1)) | 0;
    const tmp = shoe[j];
    shoe[j] = shoe[k];
    shoe[k] = tmp;
  }
  return shoe;
}

/**
 * Monte Carlo simulation of a full blackjack game: real shoe, real penetration,
 * engine-generated basic strategy, optional bet spread driven by a running count.
 *
 * Results from this function are *sampled*, not exact — always show the number of
 * rounds alongside them.
 */
export function simulate(
  config: SimulationConfig,
  onProgress?: (fraction: number) => void,
): SimulationResult {
  const started = Date.now();
  const rules = normaliseRules(config.rules);
  const tables = config.strategy ?? buildStrategyTables(rules);
  const strategy = compileStrategy(tables);
  const random = mulberry32(config.seed);

  const system = getSystem(config.countSystem);
  const tags = new Int8Array(11);
  tags[1] = system.values.A;
  for (let v = 2; v <= 9; v++) tags[v] = system.values[String(v) as '2'];
  tags[10] = system.values.T;
  const unbalancedStart = system.balanced ? 0 : 4 - 4 * rules.decks;

  const shoeSize = 52 * rules.decks;
  const cut = Math.max(20, Math.floor(shoeSize * config.penetration));
  let shoe = buildValueShoe(rules.decks, random);
  let pos = 0;
  let runningCount = unbalancedStart;
  let shoes = 1;

  const reshuffle = () => {
    shoe = buildValueShoe(rules.decks, random);
    pos = 0;
    runningCount = unbalancedStart;
    shoes++;
  };

  const draw = (): number => {
    if (pos >= shoeSize) reshuffle();
    const card = shoe[pos++];
    runningCount += tags[card];
    return card;
  };

  const { betting } = config;
  const bankrollStart = betting.bankroll;
  let bankroll = bankrollStart;
  let maxBankroll = bankrollStart;
  let minBankroll = bankrollStart;
  let peak = bankrollStart;
  let maxDrawdown = 0;

  let net = 0;
  let initialWagered = 0;
  let totalAction = 0;
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  let blackjacks = 0;
  let busts = 0;
  let doubles = 0;
  let splits = 0;
  let surrenders = 0;
  let insuranceTaken = 0;
  let resolvedHands = 0;
  let sumResult = 0;
  let sumResultSq = 0;

  const curve: SimulationPoint[] = [];
  const sampleEvery = Math.max(1, Math.floor(config.rounds / Math.max(1, config.samplePoints)));
  const progressEvery = Math.max(1, Math.floor(config.rounds / 100));

  const hands: HandSlot[] = [];

  for (let round = 0; round < config.rounds; round++) {
    if (pos >= cut) reshuffle();

    const decksRemaining = Math.max((shoeSize - pos) / 52, 0.25);
    const trueCount = system.balanced ? runningCount / decksRemaining : runningCount;

    let bet = betting.baseBet;
    if (betting.mode === 'spread') {
      const units = Math.max(1, Math.floor(trueCount) - 1) * (betting.unitsPerTrueCount ?? 1);
      bet = betting.baseBet * (trueCount > 1 ? units : 1);
    } else if (betting.mode === 'percentage') {
      bet = bankroll * (betting.percentage ?? 0.01);
    }
    bet = Math.max(betting.minBet, Math.min(betting.maxBet, bet));

    initialWagered += bet;
    totalAction += bet;
    let roundNet = 0;

    hands.length = 0;
    const p1 = draw();
    const d1 = draw();
    const p2 = draw();
    const holeCard = rules.peek ? draw() : 0;

    hands.push({ cards: [p1, p2], bet, fromSplit: false, aceSplit: false, doubled: false, surrendered: false });

    let insuranceBet = 0;
    if (rules.insuranceAllowed && d1 === 1 && config.insurance === 'count' && trueCount >= 3) {
      insuranceBet = bet / 2;
      totalAction += insuranceBet;
      insuranceTaken++;
    }

    const playerNatural = handTotal([p1, p2]).total === 21;

    if (rules.peek) {
      const dealerNatural = (d1 === 1 && holeCard === 10) || (d1 === 10 && holeCard === 1);
      if (insuranceBet > 0) roundNet += dealerNatural ? insuranceBet * rules.insurancePayout : -insuranceBet;
      if (dealerNatural) {
        resolvedHands++;
        if (playerNatural) {
          pushes++;
          blackjacks++;
        } else {
          losses++;
          roundNet -= bet;
        }
        net += roundNet;
        bankroll += roundNet;
        const r = roundNet / bet;
        sumResult += r;
        sumResultSq += r * r;
        if (bankroll > maxBankroll) maxBankroll = bankroll;
        if (bankroll < minBankroll) minBankroll = bankroll;
        if (bankroll > peak) peak = bankroll;
        else if (peak - bankroll > maxDrawdown) maxDrawdown = peak - bankroll;
        if (round % sampleEvery === 0) curve.push({ round, bankroll });
        if (onProgress && round % progressEvery === 0) onProgress(round / config.rounds);
        continue;
      }
      if (playerNatural) {
        resolvedHands++;
        blackjacks++;
        wins++;
        roundNet += bet * rules.blackjackPayout;
        net += roundNet;
        bankroll += roundNet;
        const r = roundNet / bet;
        sumResult += r;
        sumResultSq += r * r;
        if (bankroll > maxBankroll) maxBankroll = bankroll;
        if (bankroll > peak) peak = bankroll;
        if (round % sampleEvery === 0) curve.push({ round, bankroll });
        if (onProgress && round % progressEvery === 0) onProgress(round / config.rounds);
        continue;
      }
    }

    const upIdx = upIndex(d1);

    // ---- player decisions ----
    for (let i = 0; i < hands.length; i++) {
      const hand = hands[i];
      if (hand.cards.length === 1) hand.cards.push(draw());
      if (hand.aceSplit && !rules.hitSplitAces) continue;

      for (;;) {
        const { total, soft } = handTotal(hand.cards);
        if (total >= 21) break;

        const twoCards = hand.cards.length === 2;
        const canDouble = twoCards && canDoubleTotal(rules.doubleRule, total, soft) && (!hand.fromSplit || rules.doubleAfterSplit);
        const isPairHand = twoCards && hand.cards[0] === hand.cards[1];
        const canSplit =
          isPairHand &&
          hands.length <= rules.maxSplits &&
          (hand.cards[0] !== 1 || !hand.fromSplit || rules.resplitAces);
        const canSurrender = twoCards && !hand.fromSplit && rules.surrender !== 'none';

        let action: number;
        if (isPairHand && canSplit) {
          const idx = hand.cards[0] * 10 + upIdx;
          action = strategy.pair[idx];
          if (action === SPLIT) {
            // keep it
          } else {
            action = soft ? strategy.soft[total * 10 + upIdx] : strategy.hard[total * 10 + upIdx];
          }
        } else {
          action = soft ? strategy.soft[total * 10 + upIdx] : strategy.hard[total * 10 + upIdx];
        }

        if (action === DOUBLE && !canDouble) {
          action = soft ? strategy.softFallback[total * 10 + upIdx] : strategy.hardFallback[total * 10 + upIdx];
        }
        if (action === SURRENDER && !canSurrender) {
          action = soft ? strategy.softFallback[total * 10 + upIdx] : strategy.hardFallback[total * 10 + upIdx];
        }
        if (action === SPLIT && !canSplit) action = HIT;

        if (action === STAND) break;
        if (action === SURRENDER) {
          hand.surrendered = true;
          surrenders++;
          break;
        }
        if (action === DOUBLE) {
          totalAction += hand.bet;
          hand.bet *= 2;
          hand.doubled = true;
          doubles++;
          hand.cards.push(draw());
          break;
        }
        if (action === SPLIT) {
          const card = hand.cards[0];
          splits++;
          totalAction += bet;
          hand.cards = [card, draw()];
          hand.fromSplit = true;
          hand.aceSplit = card === 1;
          hands.push({
            cards: [card],
            bet,
            fromSplit: true,
            aceSplit: card === 1,
            doubled: false,
            surrendered: false,
          });
          if (hand.aceSplit && !rules.hitSplitAces) break;
          continue;
        }
        hand.cards.push(draw());
      }
    }

    // ---- dealer ----
    const dealerCards: number[] = rules.peek ? [d1, holeCard] : [d1, draw()];
    let dealerNaturalEnhc = false;
    if (!rules.peek) {
      dealerNaturalEnhc = (dealerCards[0] === 1 && dealerCards[1] === 10) || (dealerCards[0] === 10 && dealerCards[1] === 1);
      if (insuranceBet > 0) roundNet += dealerNaturalEnhc ? insuranceBet * rules.insurancePayout : -insuranceBet;
    }

    let dealerNeeded = false;
    for (let i = 0; i < hands.length; i++) {
      const hand = hands[i];
      if (hand.surrendered) continue;
      if (handTotal(hand.cards).total > 21) continue;
      dealerNeeded = true;
      break;
    }

    let dealerTotal = handTotal(dealerCards).total;
    if (dealerNeeded && !dealerNaturalEnhc) {
      for (;;) {
        const { total, soft } = handTotal(dealerCards);
        if (total > 17) break;
        if (total === 17 && !(soft && rules.hitSoft17)) break;
        dealerCards.push(draw());
      }
      dealerTotal = handTotal(dealerCards).total;
    }

    // ---- settlement ----
    for (let i = 0; i < hands.length; i++) {
      const hand = hands[i];
      resolvedHands++;
      if (hand.surrendered) {
        roundNet -= hand.bet / 2;
        losses++;
        continue;
      }
      const { total } = handTotal(hand.cards);
      if (total > 21) {
        busts++;
        losses++;
        roundNet -= hand.bet;
        continue;
      }
      if (dealerNaturalEnhc) {
        // No hole card: a dealer natural takes every chip on the layout.
        if (hands.length === 1 && hand.cards.length === 2 && total === 21 && !hand.fromSplit) {
          pushes++;
          blackjacks++;
        } else {
          losses++;
          roundNet -= hand.bet;
        }
        continue;
      }
      if (!rules.peek && hands.length === 1 && hand.cards.length === 2 && total === 21 && !hand.fromSplit) {
        blackjacks++;
        wins++;
        roundNet += hand.bet * rules.blackjackPayout;
        continue;
      }
      if (dealerTotal > 21 || total > dealerTotal) {
        wins++;
        roundNet += hand.bet;
      } else if (total === dealerTotal) {
        pushes++;
      } else {
        losses++;
        roundNet -= hand.bet;
      }
    }

    net += roundNet;
    bankroll += roundNet;
    const result = roundNet / bet;
    sumResult += result;
    sumResultSq += result * result;

    if (bankroll > maxBankroll) maxBankroll = bankroll;
    if (bankroll < minBankroll) minBankroll = bankroll;
    if (bankroll > peak) peak = bankroll;
    else if (peak - bankroll > maxDrawdown) maxDrawdown = peak - bankroll;

    if (round % sampleEvery === 0) curve.push({ round, bankroll });
    if (onProgress && round % progressEvery === 0) onProgress(round / config.rounds);
  }

  curve.push({ round: config.rounds, bankroll });
  onProgress?.(1);

  const mean = sumResult / config.rounds;
  const variance = Math.max(0, sumResultSq / config.rounds - mean * mean);

  return {
    method: 'simulation',
    rounds: config.rounds,
    resolvedHands,
    shoes,
    wins,
    losses,
    pushes,
    blackjacks,
    busts,
    doubles,
    splits,
    surrenders,
    insuranceTaken,
    winRate: wins / resolvedHands,
    loseRate: losses / resolvedHands,
    pushRate: pushes / resolvedHands,
    blackjackRate: blackjacks / resolvedHands,
    bustRate: busts / resolvedHands,
    net,
    initialWagered,
    totalAction,
    ev: net / initialWagered,
    houseEdge: -(net / initialWagered),
    rtp: 1 + net / totalAction,
    finalBankroll: bankroll,
    maxBankroll,
    minBankroll,
    maxDrawdown,
    standardDeviation: Math.sqrt(variance),
    variance,
    curve,
    elapsedMs: Date.now() - started,
    seed: config.seed,
  };
}
