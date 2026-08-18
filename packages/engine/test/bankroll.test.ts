import { describe, expect, it } from 'vitest';
import { analyseBankroll, BLACKJACK_SD_PER_HAND, kellyFraction, n0, riskOfRuin } from '../src/bankroll.js';

describe('Kelly criterion', () => {
  it('is the edge divided by the variance', () => {
    expect(kellyFraction(0.01, 1)).toBeCloseTo(0.01, 12);
    expect(kellyFraction(0.01, 2)).toBeCloseTo(0.0025, 12);
    expect(kellyFraction(0.01, BLACKJACK_SD_PER_HAND)).toBeCloseTo(0.01 / 1.3225, 12);
  });

  it('recommends nothing without an edge', () => {
    expect(kellyFraction(0)).toBe(0);
    expect(kellyFraction(-0.005)).toBeLessThan(0);
  });
});

describe('risk of ruin', () => {
  it('is certain without a positive edge', () => {
    expect(riskOfRuin(100, 0)).toBe(1);
    expect(riskOfRuin(100, -0.01)).toBe(1);
    expect(riskOfRuin(0, 0.01)).toBe(1);
  });

  it('falls as the bankroll grows', () => {
    const small = riskOfRuin(50, 0.01);
    const large = riskOfRuin(500, 0.01);
    expect(large).toBeLessThan(small);
    expect(small).toBeLessThanOrEqual(1);
    expect(large).toBeGreaterThan(0);
  });

  it('matches the closed form', () => {
    const expected = Math.exp((-2 * 200 * 0.01) / (1.15 * 1.15));
    expect(riskOfRuin(200, 0.01)).toBeCloseTo(expected, 12);
  });
});

describe('N0', () => {
  it('is infinite without an edge', () => {
    expect(n0(0)).toBe(Number.POSITIVE_INFINITY);
  });

  it('grows quickly as the edge shrinks', () => {
    expect(n0(0.01)).toBeLessThan(n0(0.005));
    expect(n0(0.01, 1.15)).toBeCloseTo(1.3225 / 0.0001, 6);
  });
});

describe('bankroll analysis', () => {
  const base = {
    bankroll: 10_000,
    baseBet: 100,
    minBet: 10,
    maxBet: 1000,
    edge: 0.01,
    strategy: 'flat' as const,
  };

  it('keeps a flat bet flat', () => {
    const result = analyseBankroll(base);
    expect(result.recommendedBet).toBe(100);
    expect(result.units).toBe(100);
    expect(result.evPerHand).toBeCloseTo(1, 10);
  });

  it('sizes a percentage bet off the bankroll', () => {
    const result = analyseBankroll({ ...base, strategy: 'percentage', percentage: 0.02 });
    expect(result.recommendedBet).toBe(200);
    expect(result.betFraction).toBeCloseTo(0.02, 12);
  });

  it('sizes a half Kelly bet off the edge and variance', () => {
    const result = analyseBankroll({ ...base, strategy: 'kelly', kellyFraction: 0.5 });
    expect(result.recommendedBet).toBeCloseTo(10_000 * (0.01 / 1.3225) * 0.5, 6);
    expect(result.kellyOptimal).toBeCloseTo(0.01 / 1.3225, 12);
  });

  it('respects the table limits', () => {
    const tiny = analyseBankroll({ ...base, strategy: 'percentage', percentage: 0.00001 });
    expect(tiny.recommendedBet).toBe(10);
    const huge = analyseBankroll({ ...base, strategy: 'percentage', percentage: 0.9 });
    expect(huge.recommendedBet).toBe(1000);
  });

  it('warns instead of pretending a losing game can be beaten by bet sizing', () => {
    const result = analyseBankroll({ ...base, edge: -0.005 });
    expect(result.warnings).toContain('non-positive-edge');
    expect(result.riskOfRuin).toBe(1);
    expect(result.n0).toBe(Number.POSITIVE_INFINITY);
  });

  it('warns about oversized bets', () => {
    expect(analyseBankroll({ ...base, baseBet: 500 }).warnings).toContain('bet-over-two-percent');
  });

  it('warns about betting past full Kelly', () => {
    const result = analyseBankroll({ ...base, strategy: 'kelly', kellyFraction: 1.5 });
    expect(result.warnings).toContain('over-full-kelly');
  });

  it('stays quiet when the bet is sensible', () => {
    expect(analyseBankroll({ ...base, baseBet: 50 }).warnings).toEqual([]);
  });

  it('projects a session as a range, not a single number', () => {
    const projection = analyseBankroll(base).session(1000);
    expect(projection.expected).toBeCloseTo(1000, 6);
    expect(projection.standardDeviation).toBeCloseTo(100 * 1.15 * Math.sqrt(1000), 6);
    expect(projection.low95).toBeLessThan(0);
    expect(projection.high95).toBeGreaterThan(projection.expected);
  });
});
