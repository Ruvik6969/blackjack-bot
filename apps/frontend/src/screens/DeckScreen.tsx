import { COUNTING_SYSTEMS, RANKS, rankLabel, type Rank } from '@bja/engine';
import { CardKeypad } from '@/components/cards';
import { CountPanel, DeckTrackerPanel, NextCardPanel } from '@/components/panels';
import { Button, Card, Chip, Row, Toggle } from '@/components/ui';
import { useT, useTableAnalysis } from '@/hooks/useApp';
import { useSettings } from '@/store/settings';
import { useTable } from '@/store/table';
import { confirmDialog } from '@/telegram/sdk';

export function DeckScreen() {
  const t = useT();
  const { analysis, count } = useTableAnalysis();
  const table = useTable();
  const advanced = useSettings((state) => state.advanced);
  const numberFormat = useSettings((state) => state.numberFormat);
  const showCounting = useSettings((state) => state.showCounting);
  const setSetting = useSettings((state) => state.set);
  const countSystem = useSettings((state) => state.countSystem);
  const customTags = useSettings((state) => state.customTags);
  const setCustomTag = useSettings((state) => state.setCustomTag);

  /** Cards seen at other seats or in the discard tray, entered straight into the shoe. */
  const markSeen = (rank: Rank): void => {
    useTable.setState((state) => ({ discarded: [...state.discarded, rank] }));
  };

  const undoSeen = (): void => {
    useTable.setState((state) => ({ discarded: state.discarded.slice(0, -1) }));
  };

  return (
    <div className="space-y-3 pb-6">
      <DeckTrackerPanel analysis={analysis} t={t} />
      <NextCardPanel analysis={analysis} t={t} numberFormat={numberFormat} />

      <Card title={t('deck.markSeen')} subtitle={t('deck.seenThisShoe')}>
        <CardKeypad onPick={markSeen} counts={analysis.deck.counts} />
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="ghost" className="flex-1" onClick={undoSeen}>
            {t('common.undo')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="flex-1"
            onClick={() => {
              void confirmDialog(t('deck.resetConfirm')).then((confirmed) => {
                if (confirmed) table.resetShoe();
              });
            }}
          >
            {t('deck.reset')}
          </Button>
        </div>
        <p className="hint mt-2 tabular">
          {t('deck.seenThisShoe')}: {table.discarded.length}
        </p>
      </Card>

      <Card title={t('count.title')}>
        <Row label={t('settings.showCounting')}>
          <Toggle checked={showCounting} onChange={(value) => setSetting('showCounting', value)} />
        </Row>
        {showCounting && (
          <>
            <div className="scroll-x mt-2 flex gap-1.5 pb-1">
              {COUNTING_SYSTEMS.map((system) => (
                <Chip
                  key={system.id}
                  active={countSystem === system.id}
                  onClick={() => setSetting('countSystem', system.id)}
                >
                  {system.name}
                </Chip>
              ))}
              <Chip active={countSystem === 'custom'} onClick={() => setSetting('countSystem', 'custom')}>
                {t('count.custom')}
              </Chip>
            </div>
            {countSystem !== 'custom' && (
              <p className="hint mt-2">{COUNTING_SYSTEMS.find((system) => system.id === countSystem)?.description}</p>
            )}
            {countSystem === 'custom' && (
              <div className="mt-3 grid grid-cols-7 gap-1.5">
                {RANKS.map((rank) => (
                  <div key={rank} className="rounded-xl border p-1 text-center" style={{ borderColor: 'var(--hairline)' }}>
                    <div className="text-[11px] font-bold text-ink-secondary">{rankLabel(rank)}</div>
                    <input
                      type="number"
                      value={customTags[rank]}
                      step={0.5}
                      onChange={(event) => setCustomTag(rank, Number(event.target.value) || 0)}
                      className="tabular w-full bg-transparent text-center text-[14px] font-bold outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Card>

      {showCounting && <CountPanel count={count} t={t} advanced={advanced} />}
    </div>
  );
}
