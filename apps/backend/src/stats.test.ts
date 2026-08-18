import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildStats } from './routes.js';

function hand(result: string, payout: number, extra: Partial<{ ev: number; bet: number; action: string }> = {}) {
  return {
    result,
    payout,
    ev: extra.ev ?? 0,
    bet: extra.bet ?? 10,
    action: extra.action ?? 'stand',
    playedAt: new Date('2026-01-01T00:00:00Z'),
  };
}

describe('session statistics', () => {
  it('returns zeroes for an empty history instead of NaN', () => {
    const stats = buildStats([]);
    assert.equal(stats.hands, 0);
    assert.equal(stats.winRate, 0);
    assert.equal(stats.averageEv, 0);
    assert.equal(stats.realisedEdge, 0);
    assert.deepEqual(stats.curve, []);
  });

  it('counts each result type', () => {
    const stats = buildStats([
      hand('win', 10),
      hand('lose', -10),
      hand('push', 0),
      hand('blackjack', 15),
      hand('surrender', -5),
    ]);
    assert.equal(stats.hands, 5);
    assert.equal(stats.wins, 2); // a natural counts as a win as well
    assert.equal(stats.blackjacks, 1);
    assert.equal(stats.losses, 2);
    assert.equal(stats.pushes, 1);
    assert.equal(stats.surrenders, 1);
  });

  it('counts doubles and splits from the action taken', () => {
    const stats = buildStats([hand('win', 20, { action: 'double' }), hand('lose', -10, { action: 'split' })]);
    assert.equal(stats.doubles, 1);
    assert.equal(stats.splits, 1);
  });

  it('computes rates over the right denominators', () => {
    const stats = buildStats([hand('win', 10), hand('lose', -10), hand('push', 0), hand('push', 0)]);
    assert.equal(stats.winRate, 0.25);
    assert.equal(stats.decidedWinRate, 0.5); // pushes excluded
    assert.equal(stats.pushRate, 0.5);
  });

  it('tracks net, extremes and realised edge', () => {
    const stats = buildStats([
      hand('win', 30, { bet: 20 }),
      hand('lose', -20, { bet: 20 }),
      hand('lose', -60, { bet: 60 }),
    ]);
    assert.equal(stats.net, -50);
    assert.equal(stats.wagered, 100);
    assert.equal(stats.biggestWin, 30);
    assert.equal(stats.biggestLoss, -60);
    assert.equal(stats.realisedEdge, -0.5);
    assert.equal(stats.averageResult, -50 / 3);
  });

  it('follows the bankroll curve and the deepest drawdown', () => {
    const stats = buildStats([hand('win', 100), hand('lose', -40), hand('lose', -30), hand('win', 20)]);
    assert.deepEqual(
      stats.curve.map((point) => point.bankroll),
      [100, 60, 30, 50],
    );
    assert.equal(stats.maxDrawdown, 70);
  });

  it('averages the expected value across hands', () => {
    const stats = buildStats([hand('win', 10, { ev: 0.4 }), hand('lose', -10, { ev: -0.2 })]);
    assert.ok(Math.abs(stats.averageEv - 0.1) < 1e-12);
  });

  it('keeps the curve bounded for a long history', () => {
    const rows = Array.from({ length: 900 }, () => hand('win', 1));
    assert.equal(buildStats(rows).curve.length, 500);
  });
});
