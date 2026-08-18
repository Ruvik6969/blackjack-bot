/**
 * @bja/engine — the Blackjack maths, with no UI, storage or framework attached.
 *
 * Two kinds of number come out of this package and they are never mixed up:
 *   - `method: 'exact'`      results are computed by full enumeration against the
 *                            actual remaining shoe composition.
 *   - `method: 'simulation'` results are sampled; the sample size always travels
 *                            with the number so it can be shown to the user.
 */

export * from './types.js';
export * from './cards.js';
export * from './rules.js';
export * from './hand.js';
export * from './deck.js';
export * from './dealer.js';
export * from './analysis.js';
export * from './strategy.js';
export * from './counting.js';
export * from './simulator.js';
export * from './bankroll.js';
