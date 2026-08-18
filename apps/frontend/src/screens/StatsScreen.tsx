import { useMemo } from 'react';
import { DonutChart, LineChart } from '@/components/charts';
import { Button, Card, Empty, StatTile } from '@/components/ui';
import { useT } from '@/hooks/useApp';
import { formatEv, formatProbability, formatSignedMoney } from '@/lib/format';
import { computeStats, handsToCsv, useSession } from '@/store/session';
import { useSettings } from '@/store/settings';
import { confirmDialog } from '@/telegram/sdk';

function download(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function StatsScreen({ onOpenHistory }: { onOpenHistory: () => void }) {
  const t = useT();
  const hands = useSession((state) => state.hands);
  const clear = useSession((state) => state.clear);
  const sync = useSession((state) => state.sync);
  const numberFormat = useSettings((state) => state.numberFormat);
  const advanced = useSettings((state) => state.advanced);

  const stats = useMemo(() => computeStats(hands), [hands]);

  if (stats.hands === 0) {
    return (
      <div className="space-y-3 pb-6">
        <Card title={t('stats.title')}>
          <Empty>{t('stats.empty')}</Empty>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-6">
      <Card title={t('stats.title')} subtitle={sync === 'offline' ? t('settings.syncOffline') : undefined}>
        <div className="grid grid-cols-3 gap-2">
          <StatTile label={t('stats.hands')} value={stats.hands} />
          <StatTile label={t('stats.winRate')} value={formatProbability(stats.winRate, numberFormat)} />
          <StatTile
            label={t('stats.net')}
            value={formatSignedMoney(stats.net)}
            tone={stats.net > 0 ? 'good' : stats.net < 0 ? 'bad' : 'default'}
          />
        </div>
        {stats.hands < 30 && <p className="hint mt-3">{t('stats.smallSample', { n: stats.hands })}</p>}
      </Card>

      <Card title={t('stats.results')}>
        <DonutChart
          centreValue={stats.hands}
          centreLabel={t('stats.hands')}
          slices={[
            { key: 'win', label: t('stats.wins'), value: stats.wins, colour: 'var(--series-1)' },
            { key: 'push', label: t('stats.pushes'), value: stats.pushes, colour: 'var(--series-neutral)' },
            { key: 'lose', label: t('stats.losses'), value: stats.losses, colour: 'var(--series-negative)' },
          ]}
        />
      </Card>

      <Card title={t('stats.bankroll')}>
        <LineChart
          data={stats.curve.map((point) => ({ x: point.index, y: point.bankroll }))}
          label={t('stats.bankroll')}
          formatValue={(value) => formatSignedMoney(value)}
          formatX={(value) => `#${Math.round(value)}`}
          zeroLine
        />
      </Card>

      <Card title={t('stats.winRateChart')}>
        <LineChart
          data={stats.winRateCurve.map((point) => ({ x: point.index, y: point.value }))}
          label={t('stats.winRate')}
          colour="var(--series-3)"
          formatValue={(value) => `${(value * 100).toFixed(0)}%`}
          formatX={(value) => `#${Math.round(value)}`}
          domain={[0, 1]}
          area={false}
        />
      </Card>

      <Card title={t('stats.evChart')}>
        <LineChart
          data={stats.evCurve.map((point) => ({ x: point.index, y: point.value }))}
          label={t('stats.avgEv')}
          colour="var(--series-2)"
          formatValue={(value) => formatEv(value, 2)}
          formatX={(value) => `#${Math.round(value)}`}
          zeroLine
          area={false}
        />
      </Card>

      <Card title={t('stats.title')}>
        <div className="grid grid-cols-2 gap-2">
          <StatTile label={t('stats.wins')} value={stats.wins} />
          <StatTile label={t('stats.losses')} value={stats.losses} />
          <StatTile label={t('stats.pushes')} value={stats.pushes} />
          <StatTile label={t('stats.blackjacks')} value={stats.blackjacks} />
          <StatTile label={t('stats.doubles')} value={stats.doubles} />
          <StatTile label={t('stats.splits')} value={stats.splits} />
          <StatTile label={t('stats.surrenders')} value={stats.surrenders} />
          <StatTile label={t('stats.decidedWinRate')} value={formatProbability(stats.decidedWinRate, numberFormat)} />
          <StatTile label={t('stats.avgResult')} value={formatSignedMoney(stats.averageResult, 2)} />
          <StatTile label={t('stats.avgEv')} value={formatEv(stats.averageEv)} />
          <StatTile
            label={t('stats.biggestWin')}
            value={formatSignedMoney(stats.biggestWin)}
            tone={stats.biggestWin > 0 ? 'good' : 'default'}
          />
          <StatTile
            label={t('stats.biggestLoss')}
            value={formatSignedMoney(stats.biggestLoss)}
            tone={stats.biggestLoss < 0 ? 'bad' : 'default'}
          />
          {advanced && (
            <>
              <StatTile label={t('stats.wagered')} value={stats.wagered.toLocaleString()} />
              <StatTile label={t('stats.realisedEdge')} value={`${(stats.realisedEdge * 100).toFixed(2)}%`} />
              <StatTile label={t('stats.maxDrawdown')} value={formatSignedMoney(-stats.maxDrawdown)} tone="bad" />
            </>
          )}
        </div>
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            onClick={() =>
              download(
                `blackjack-history-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ exportedAt: new Date().toISOString(), stats, hands }, null, 2),
                'application/json',
              )
            }
          >
            {t('stats.exportJson')}
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              download(
                `blackjack-history-${new Date().toISOString().slice(0, 10)}.csv`,
                handsToCsv(hands),
                'text/csv;charset=utf-8',
              )
            }
          >
            {t('stats.exportCsv')}
          </Button>
        </div>
        <Button className="mt-2" size="lg" variant="ghost" onClick={onOpenHistory}>
          {t('history.title')} ({hands.length})
        </Button>
        <Button
          className="mt-2"
          size="lg"
          variant="danger"
          onClick={() => {
            void confirmDialog(t('stats.clearConfirm')).then((confirmed) => {
              if (confirmed) clear();
            });
          }}
        >
          {t('stats.clearSession')}
        </Button>
      </Card>
    </div>
  );
}
