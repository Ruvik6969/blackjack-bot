import { useEffect, useMemo, useState } from 'react';
import { describeRules, strategyCode, type StrategyRow, type StrategyTables } from '@bja/engine';
import { Card, ProgressBar, Segmented } from '@/components/ui';
import { useEngineWorker } from '@/hooks/useEngineWorker';
import { useT } from '@/hooks/useApp';
import { useSettings } from '@/store/settings';

/**
 * Cell colours use the three all-pairs-validated hues for the three common actions,
 * plus two distinct non-hue treatments. Every cell also carries its letter code, so
 * the chart is readable without relying on colour at all.
 */
const CODE_STYLE: Record<string, { background: string; colour: string; ring?: boolean }> = {
  H: { background: 'var(--series-2)', colour: '#fff' },
  S: { background: 'var(--series-1)', colour: '#fff' },
  D: { background: 'var(--series-3)', colour: '#fff' },
  Ds: { background: 'var(--series-3)', colour: '#fff', ring: true },
  P: { background: 'var(--series-4)', colour: '#fff' },
  R: { background: 'var(--series-neutral)', colour: '#0b0f14' },
  Rs: { background: 'var(--series-neutral)', colour: '#0b0f14', ring: true },
};

function ChartTable({ rows, upcards, label }: { rows: StrategyRow[]; upcards: string[]; label: string }) {
  return (
    <div className="scroll-x">
      <table className="w-full min-w-[320px] border-separate" style={{ borderSpacing: '2px' }}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th className="w-10 text-[10px] font-semibold text-ink-muted">{label}</th>
            {upcards.map((upcard) => (
              <th key={upcard} className="text-[11px] font-bold text-ink-secondary">
                {upcard === 'T' ? '10' : upcard}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th className="tabular pr-1 text-right text-[11px] font-bold text-ink-secondary">{row.label}</th>
              {upcards.map((upcard) => {
                const cell = row.cells[upcard];
                const code = strategyCode(cell);
                const style = CODE_STYLE[code] ?? CODE_STYLE.H;
                return (
                  <td key={upcard} className="p-0">
                    <div
                      className="relative flex h-8 items-center justify-center rounded-[5px] text-[11px] font-bold"
                      style={{
                        background: style.background,
                        color: style.colour,
                        boxShadow: style.ring ? 'inset 0 0 0 2px var(--surface-1)' : undefined,
                      }}
                      title={`EV ${cell.ev.toFixed(4)}`}
                    >
                      {code}
                      {cell.margin < 0.01 && (
                        <span
                          className="absolute bottom-[2px] right-[3px] h-[3px] w-[3px] rounded-full"
                          style={{ background: style.colour, opacity: 0.75 }}
                        />
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StrategyScreen() {
  const t = useT();
  const rules = useSettings((state) => state.rules);
  const { buildStrategy, busy, progress } = useEngineWorker();
  const [tables, setTables] = useState<StrategyTables | null>(null);
  const [section, setSection] = useState<'hard' | 'soft' | 'pairs'>('hard');
  const [error, setError] = useState<string | null>(null);

  const rulesKey = useMemo(() => JSON.stringify(rules), [rules]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    buildStrategy(rules)
      .then((result) => {
        if (!cancelled) setTables(result);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'could not build the chart');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey, buildStrategy]);

  const rows = tables ? tables[section] : [];

  return (
    <div className="space-y-3 pb-6">
      <Card title={t('strategy.title')} subtitle={describeRules(rules)}>
        <Segmented
          value={section}
          onChange={setSection}
          options={[
            { value: 'hard', label: t('strategy.hard') },
            { value: 'soft', label: t('strategy.soft') },
            { value: 'pairs', label: t('strategy.pairs') },
          ]}
        />
        <div className="mt-3">
          {busy && !tables && (
            <>
              <p className="hint mb-2">{t('strategy.building')}</p>
              <ProgressBar value={progress} />
            </>
          )}
          {error && <p className="text-[13px]" style={{ color: 'var(--status-critical)' }}>{error}</p>}
          {tables && <ChartTable rows={rows} upcards={tables.upcards} label={t('strategy.upcard')} />}
        </div>
        {tables && (
          <p className="hint mt-3">
            {t('strategy.note')} · {tables.elapsedMs} ms
          </p>
        )}
      </Card>

      <Card title={t('strategy.legend')}>
        <ul className="space-y-2">
          {(
            [
              ['H', 'strategy.legend.h'],
              ['S', 'strategy.legend.s'],
              ['D', 'strategy.legend.d'],
              ['Ds', 'strategy.legend.ds'],
              ['P', 'strategy.legend.p'],
              ['R', 'strategy.legend.r'],
              ['Rs', 'strategy.legend.rs'],
            ] as const
          ).map(([code, key]) => {
            const style = CODE_STYLE[code];
            return (
              <li key={code} className="flex items-center gap-3">
                <span
                  className="flex h-7 w-9 items-center justify-center rounded-[5px] text-[11px] font-bold"
                  style={{
                    background: style.background,
                    color: style.colour,
                    boxShadow: style.ring ? 'inset 0 0 0 2px var(--surface-1)' : undefined,
                  }}
                >
                  {code}
                </span>
                <span className="text-[14px] text-ink-secondary">{t(key)}</span>
              </li>
            );
          })}
        </ul>
        <p className="hint mt-3">{t('strategy.close')}</p>
      </Card>
    </div>
  );
}
