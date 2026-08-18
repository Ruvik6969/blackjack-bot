/**
 * Bankroll mathematics.
 *
 * These are risk measurements, not promises. Every figure here assumes the stated
 * edge and variance hold for every hand played, which no real session guarantees.
 */

export type BettingStrategy = 'flat' | 'percentage' | 'kelly';

/**
 * Risk warnings, as codes. The engine carries no user-facing prose so the interface
 * can present them in whatever language the user is reading.
 */
export type BankrollWarning = 'non-positive-edge' | 'bet-over-two-percent' | 'over-full-kelly';

/** Standard deviation of a single flat-bet blackjack hand, in units of the bet. */
export const BLACKJACK_SD_PER_HAND = 1.15;

export interface BankrollInput {
  /** Bankroll in currency units. */
  bankroll: number;
  /** Base bet in the same units. */
  baseBet: number;
  minBet: number;
  maxBet: number;
  /** Player edge per hand as a fraction of the bet: +0.005 means half a percent in your favour. */
  edge: number;
  /** Standard deviation per hand, in units of the bet. */
  sdPerHand?: number;
  strategy: BettingStrategy;
  /** Fraction of bankroll wagered per hand for the percentage strategy. */
  percentage?: number;
  /** Fraction of full Kelly to use — half Kelly (0.5) is the common compromise. */
  kellyFraction?: number;
}

export interface BankrollAnalysis {
  strategy: BettingStrategy;
  recommendedBet: number;
  /** Fraction of the bankroll the recommended bet represents. */
  betFraction: number;
  /** Full-Kelly fraction of bankroll for the given edge and variance. */
  kellyOptimal: number;
  units: number;
  edge: number;
  sdPerHand: number;
  variancePerHand: number;
  /** Expected value per hand, in currency units, at the recommended bet. */
  evPerHand: number;
  sdPerHandCurrency: number;
  /** Hands needed before expected profit equals one standard deviation. */
  n0: number;
  /** Probability of losing the whole bankroll before doubling it, at this bet size. */
  riskOfRuin: number;
  /** Expected result and spread over a session of the given length. */
  session: (hands: number) => SessionProjection;
  warnings: BankrollWarning[];
}

export interface SessionProjection {
  hands: number;
  expected: number;
  standardDeviation: number;
  /** Central 95% interval for the session result. */
  low95: number;
  high95: number;
}

/** Full Kelly stake as a fraction of bankroll: edge divided by variance. */
export function kellyFraction(edge: number, sdPerHand = BLACKJACK_SD_PER_HAND): number {
  const variance = sdPerHand * sdPerHand;
  if (variance <= 0) return 0;
  return edge / variance;
}

/**
 * Risk of ruin for a fixed bet, using the standard diffusion approximation
 * RoR = exp(-2 * bankroll * edge / variance), with bankroll and variance in bet units.
 * Returns 1 when the edge is not positive, because ruin is then certain given enough hands.
 */
export function riskOfRuin(bankrollUnits: number, edge: number, sdPerHand = BLACKJACK_SD_PER_HAND): number {
  if (edge <= 0) return 1;
  if (bankrollUnits <= 0) return 1;
  const variance = sdPerHand * sdPerHand;
  const exponent = (-2 * bankrollUnits * edge) / variance;
  return Math.min(1, Math.exp(exponent));
}

/** Hands required for the expected win to reach one standard deviation. */
export function n0(edge: number, sdPerHand = BLACKJACK_SD_PER_HAND): number {
  if (edge <= 0) return Number.POSITIVE_INFINITY;
  return (sdPerHand * sdPerHand) / (edge * edge);
}

export function analyseBankroll(input: BankrollInput): BankrollAnalysis {
  const sd = input.sdPerHand ?? BLACKJACK_SD_PER_HAND;
  const variance = sd * sd;
  const kelly = kellyFraction(input.edge, sd);
  const warnings: BankrollWarning[] = [];

  let bet: number;
  switch (input.strategy) {
    case 'flat':
      bet = input.baseBet;
      break;
    case 'percentage':
      bet = input.bankroll * (input.percentage ?? 0.01);
      break;
    case 'kelly':
      bet = input.bankroll * kelly * (input.kellyFraction ?? 0.5);
      break;
  }

  if (input.edge <= 0) warnings.push('non-positive-edge');
  bet = Math.max(input.minBet, Math.min(input.maxBet, bet));
  if (input.bankroll > 0 && bet / input.bankroll > 0.02 && input.edge > 0) {
    warnings.push('bet-over-two-percent');
  }
  if (input.strategy === 'kelly' && (input.kellyFraction ?? 0.5) > 1) {
    warnings.push('over-full-kelly');
  }

  const units = bet > 0 ? input.bankroll / bet : 0;
  const evPerHand = bet * input.edge;
  const sdCurrency = bet * sd;

  return {
    strategy: input.strategy,
    recommendedBet: bet,
    betFraction: input.bankroll > 0 ? bet / input.bankroll : 0,
    kellyOptimal: kelly,
    units,
    edge: input.edge,
    sdPerHand: sd,
    variancePerHand: variance,
    evPerHand,
    sdPerHandCurrency: sdCurrency,
    n0: n0(input.edge, sd),
    riskOfRuin: riskOfRuin(units, input.edge, sd),
    session: (hands: number): SessionProjection => {
      const expected = evPerHand * hands;
      const deviation = sdCurrency * Math.sqrt(hands);
      return {
        hands,
        expected,
        standardDeviation: deviation,
        low95: expected - 1.96 * deviation,
        high95: expected + 1.96 * deviation,
      };
    },
    warnings,
  };
}
