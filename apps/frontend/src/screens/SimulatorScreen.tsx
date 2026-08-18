import { useState } from 'react';
import { describeRules, type SimulationResult } from '@bja/engine';
import { DonutChart, LineChart } from '@/components/charts';
import { Button, Card, Chip, NumberField, ProgressBar, Row, Segmented, StatTile, Toggle } from '@/components/ui';
import { useEngineWorker } from '@/hooks/useEngineWorker';
import { useT } from '@/hooks/useApp';
import { formatCompact, formatDuration, formatSignedMoney } from '@/lib/format';
import { useSettings } from '@/store/settings';

const ROUND_OPTIONS = [10_000, 100_000, 1_000_000];

export function SimulatorScreen() {
  const t = useT();
  const rules = useSettings((state) => state.rules);
  const penetration = useSettings((state) => state.penetration);
  const countSystem = useSettings((state) => state.countSystem);
  const { runSimulation, busy, progress } = useEngineWorker();

  const [rounds, setRounds] = useState(100_000);
  const [mode, setMode] = useState<'flat' | 'spread' | 'percentage'>('flat');
  const [baseBet, setBaseBet] = useState(10);
  const [maxBet, setMaxBet] = useState(200);
  const [bankroll, setBankroll] = useState(2000);
  const [insurance, setInsurance] = useState(false);
  const [seed, setSeed] = useState(20260818);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (): void => {
    setError(null);
    runSimulation({
      rules,
      rounds,
      penetration,
      betting: {
        mode,
        baseBet,
        minBet: baseBet,
        maxBet: mode === 'flat' ? baseBet : maxBet,
        bankroll,
        percentage: 0.01,
        unitsPerTrueCount: 1,
      },
      countSystem: countSystem === 'custom' ? 'hi-lo' : countSystem,
      insurance: insurance ? 'count' : 'never',
      seed,
      samplePoints: 160,
    })
      .then(setResult)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'simulation failed'));
  };

  return (
    <div className="space-y-3 pb-6">
      <Card title={t('sim.title')} subtitle={describeRules(rules)}>
        <div className="mb-3">
          <span className="section-title">{t('sim.rounds')}</span>
          <div className="mt-2 flex gap-1.5">
            {ROUND_OPTIONS.map((option) => (
              <Chip key={option} active={rounds === option} onClick={() => setRounds(option)}>
                {formatCompact(option)}
              </Chip>
            ))}
          </div>
        </div>

        <Row label={t('sim.betting')}>
          <div className="w-[200px]">
            <Segmented
              size="sm"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'flat', label: t('sim.betting.flat') },
                { value: 'spread', label: t('sim.betting.spread') },
              ]}
            />
          </div>
        </Row>
        <Row label={t('sim.baseBet')}>
          <NumberField value={baseBet} onChange={setBaseBet} min={1} step={5} />
        </Row>
        {mode === 'spread' && (
          <Row label={t('sim.maxBet')} hint={t('count.system')}>
            <NumberField value={maxBet} onChange={setMaxBet} min={baseBet} step={10} />
          </Row>
        )}
        <Row label={t('sim.bankroll')}>
          <NumberField value={bankroll} onChange={setBankroll} min={0} step={100} />
        </Row>
        <Row label={t('sim.insurance')}>
          <Toggle checked={insurance} onChange={setInsurance} />
        </Row>
        <Row label={t('sim.seed')}>
          <NumberField value={seed} onChange={setSeed} min={1} step={1} />
        </Row>

        <Button size="lg" variant="primary" className="mt-3" disabled={busy} onClick={run}>
          {busy ? t('sim.running') : t('sim.run')}
        </Button>
        {busy && (
          <div className="mt-3">
            <ProgressBar value={progress} />
            <p className="hint mt-1 tabular">{Math.round(progress * 100)}%</p>
          </div>
        )}
        {error && <p className="mt-2 text-[13px]" style={{ color: 'var(--status-critical)' }}>{error}</p>}
      </Card>

      {result && (
        <>
          <Card title={t('sim.results')} subtitle={t('common.simulated')}>
            <div className="grid grid-cols-3 gap-2">
              <StatTile label={t('sim.winPct')} value={`${(result.winRate * 100).toFixed(2)}%`} />
              <StatTile label={t('sim.pushPct')} value={`${(result.pushRate * 100).toFixed(2)}%`} />
              <StatTile label={t('sim.losePct')} value={`${(result.loseRate * 100).toFixed(2)}%`} />
              <StatTile label={t('sim.blackjackPct')} value={`${(result.blackjackRate * 100).toFixed(2)}%`} />
              <StatTile label={t('sim.bustPct')} value={`${(result.bustRate * 100).toFixed(2)}%`} />
              <StatTile
                label={t('sim.houseEdge')}
                value={`${(result.houseEdge * 100).toFixed(3)}%`}
                tone={result.houseEdge > 0 ? 'bad' : 'good'}
              />
              <StatTile label={t('sim.rtp')} value={`${(result.rtp * 100).toFixed(2)}%`} />
              <StatTile
                label={t('sim.ev')}
                value={`${(result.ev * 100).toFixed(3)}%`}
                tone={result.ev >= 0 ? 'good' : 'bad'}
              />
              <StatTile label={t('sim.sd')} value={result.standardDeviation.toFixed(3)} />
            </div>
            <p className="hint mt-3">{t('sim.disclaimer', { n: result.rounds.toLocaleString() })}</p>
            <p className="hint mt-1">{t('sim.elapsed', { ms: formatDuration(result.elapsedMs) })}</p>
          </Card>

          <Card title={t('stats.results')}>
            <DonutChart
              centreValue={formatCompact(result.resolvedHands)}
              centreLabel={t('common.hands')}
              slices={[
                { key: 'win', label: t('stats.wins'), value: result.wins, colour: 'var(--series-1)' },
                { key: 'push', label: t('stats.pushes'), value: result.pushes, colour: 'var(--series-neutral)' },
                { key: 'lose', label: t('stats.losses'), value: result.losses, colour: 'var(--series-negative)' },
              ]}
            />
          </Card>

          <Card title={t('sim.curve')}>
            <LineChart
              data={result.curve.map((point) => ({ x: point.round, y: point.bankroll }))}
              label={t('stats.bankroll')}
              formatValue={(value) => formatCompact(Math.round(value))}
              formatX={(value) => formatCompact(Math.round(value))}
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <StatTile
                label={t('sim.net')}
                value={formatSignedMoney(result.net)}
                tone={result.net > 0 ? 'good' : 'bad'}
              />
              <StatTile label={t('sim.drawdown')} value={formatSignedMoney(-result.maxDrawdown)} tone="bad" />
              <StatTile label={t('sim.shoes')} value={result.shoes.toLocaleString()} />
              <StatTile label={t('stats.doubles')} value={formatCompact(result.doubles)} />
              <StatTile label={t('stats.splits')} value={formatCompact(result.splits)} />
              <StatTile label={t('stats.surrenders')} value={formatCompact(result.surrenders)} />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
