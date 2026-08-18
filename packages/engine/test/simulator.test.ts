import { beforeAll, describe, expect, it } from 'vitest';
import { compileStrategy, mulberry32, simulate, type SimulationConfig } from '../src/simulator.js';
import { buildStrategyTables, type StrategyTables } from '../src/strategy.js';
import { DEFAULT_RULES } from '../src/rules.js';
import type { Rules } from '../src/types.js';

const RULES: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: false, surrender: 'late' };

let tables: StrategyTables;

beforeAll(() => {
  tables = buildStrategyTables(RULES);
}, 120_000);

function config(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    rules: RULES,
    rounds: 60_000,
    penetration: 0.75,
    betting: { mode: 'flat', baseBet: 10, minBet: 10, maxBet: 10, bankroll: 1000 },
    countSystem: 'hi-lo',
    insurance: 'never',
    seed: 12345,
    samplePoints: 100,
    strategy: tables,
    ...overrides,
  };
}

describe('random number generator', () => {
  it('is reproducible and stays inside the unit interval', () => {
    const a = mulberry32(99);
    const b = mulberry32(99);
    for (let i = 0; i < 1000; i++) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('is roughly uniform', () => {
    const random = mulberry32(1);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) buckets[Math.floor(random() * 10)]++;
    for (const bucket of buckets) expect(Math.abs(bucket - 10_000)).toBeLessThan(600);
  });
});

describe('compiled strategy', () => {
  it('mirrors the chart it was built from', () => {
    const compiled = compileStrategy(tables);
    // hard 20 vs 2 (column index 0) must stand, encoded as 1.
    expect(compiled.hard[20 * 10 + 0]).toBe(1);
    // hard 11 vs 6 must double, encoded as 2.
    expect(compiled.hard[11 * 10 + 4]).toBe(2);
    // pair of aces vs 6 must split, encoded as 3.
    expect(compiled.pair[1 * 10 + 4]).toBe(3);
  });
});

describe('simulation results', () => {
  it('is deterministic for a given seed', () => {
    const a = simulate(config());
    const b = simulate(config());
    expect(b.net).toBe(a.net);
    expect(b.wins).toBe(a.wins);
    expect(b.houseEdge).toBeCloseTo(a.houseEdge, 12);
  });

  it('produces a different result for a different seed', () => {
    const a = simulate(config({ seed: 1 }));
    const b = simulate(config({ seed: 2 }));
    expect(a.net).not.toBe(b.net);
  });

  it('accounts for every resolved hand', () => {
    const result = simulate(config());
    expect(result.wins + result.losses + result.pushes).toBe(result.resolvedHands);
    expect(result.resolvedHands).toBeGreaterThanOrEqual(result.rounds);
    expect(result.rounds).toBe(60_000);
  });

  it('lands on the published house edge for a standard six deck game', () => {
    // 6D, S17, 3:2, DAS, late surrender is about 0.4% in the house's favour.
    // With 60k rounds the standard error of the mean is roughly 0.5%, so the band is wide
    // on purpose — a result outside it means the play logic is wrong, not unlucky.
    const result = simulate(config({ rounds: 120_000 }));
    expect(result.houseEdge).toBeGreaterThan(-0.012);
    expect(result.houseEdge).toBeLessThan(0.018);
    expect(result.rtp).toBeGreaterThan(0.97);
    expect(result.rtp).toBeLessThan(1.02);
  }, 120_000);

  it('makes a 6:5 game clearly worse than a 3:2 game', () => {
    const fair = simulate(config({ rounds: 120_000, seed: 7 }));
    const short = simulate(config({ rounds: 120_000, seed: 7, rules: { ...RULES, blackjackPayout: 1.2 } }));
    expect(short.houseEdge).toBeGreaterThan(fair.houseEdge + 0.008);
  }, 120_000);

  it('deals naturals at close to the theoretical rate', () => {
    const result = simulate(config({ rounds: 120_000 }));
    // About 4.75% of hands are naturals.
    expect(result.blackjackRate).toBeGreaterThan(0.04);
    expect(result.blackjackRate).toBeLessThan(0.056);
  }, 120_000);

  it('busts the player at a plausible rate', () => {
    const result = simulate(config());
    expect(result.bustRate).toBeGreaterThan(0.1);
    expect(result.bustRate).toBeLessThan(0.22);
  });

  it('splits and doubles when the chart says so', () => {
    const result = simulate(config());
    expect(result.doubles).toBeGreaterThan(result.rounds * 0.05);
    expect(result.splits).toBeGreaterThan(result.rounds * 0.01);
    expect(result.surrenders).toBeGreaterThan(0);
  });

  it('never surrenders on a table without surrender', () => {
    const result = simulate(config({ rules: { ...RULES, surrender: 'none' } }));
    expect(result.surrenders).toBe(0);
  });

  it('reshuffles according to the penetration setting', () => {
    const deep = simulate(config({ rounds: 20_000, penetration: 0.9 }));
    const shallow = simulate(config({ rounds: 20_000, penetration: 0.5 }));
    expect(shallow.shoes).toBeGreaterThan(deep.shoes);
  });

  it('tracks the bankroll curve and drawdown', () => {
    const result = simulate(config());
    expect(result.curve.length).toBeGreaterThan(50);
    expect(result.curve[result.curve.length - 1].bankroll).toBeCloseTo(result.finalBankroll, 8);
    expect(result.maxBankroll).toBeGreaterThanOrEqual(result.finalBankroll - 1e-9);
    expect(result.maxDrawdown).toBeGreaterThanOrEqual(0);
    expect(result.finalBankroll).toBeCloseTo(1000 + result.net, 8);
  });

  it('has a standard deviation near the known value for flat betting', () => {
    const result = simulate(config({ rounds: 120_000 }));
    expect(result.standardDeviation).toBeGreaterThan(1.0);
    expect(result.standardDeviation).toBeLessThan(1.35);
  }, 120_000);

  it('reports progress from zero to one', () => {
    const seen: number[] = [];
    simulate(config({ rounds: 5000 }), (fraction) => seen.push(fraction));
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[0]).toBeLessThan(0.1);
    expect(seen[seen.length - 1]).toBe(1);
  });

  it('spreads the bet with the count when asked to', () => {
    const spread = simulate(
      config({
        rounds: 60_000,
        betting: { mode: 'spread', baseBet: 10, minBet: 10, maxBet: 120, bankroll: 5000, unitsPerTrueCount: 1 },
      }),
    );
    expect(spread.totalAction / spread.rounds).toBeGreaterThan(11);
    expect(spread.initialWagered).toBeGreaterThan(60_000 * 10);
  });

  it('only takes insurance when configured to', () => {
    expect(simulate(config()).insuranceTaken).toBe(0);
    expect(simulate(config({ insurance: 'count', rounds: 60_000 })).insuranceTaken).toBeGreaterThan(0);
  });

  it('builds its own strategy tables when none are supplied', () => {
    const result = simulate(config({ rounds: 2000, strategy: undefined }));
    expect(result.rounds).toBe(2000);
  }, 120_000);
});
