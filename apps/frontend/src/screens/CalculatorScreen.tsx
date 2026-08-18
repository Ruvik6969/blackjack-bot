import { useMemo, useState } from 'react';
import { analyzeHand, buildDeck, describeHand, evaluateHand, type Rank } from '@bja/engine';
import { CardKeypad, CardSlot, PlayingCard } from '@/components/cards';
import { ActionTable, AdvancedPanel, DeckTrackerPanel, NextCardPanel, ProbabilityPanel, RecommendationCard } from '@/components/panels';
import { Button, Card, Segmented } from '@/components/ui';
import { useT } from '@/hooks/useApp';
import { useSettings } from '@/store/settings';
import { useTable } from '@/store/table';

type Target = 'player' | 'dealer' | 'removed';

export function CalculatorScreen() {
  const t = useT();
  const rules = useSettings((state) => state.rules);
  const numberFormat = useSettings((state) => state.numberFormat);
  const advanced = useSettings((state) => state.advanced);

  const [player, setPlayer] = useState<Rank[]>([]);
  const [dealer, setDealer] = useState<Rank[]>([]);
  const [removed, setRemoved] = useState<Rank[]>([]);
  const [target, setTarget] = useState<Target>('dealer');

  const analysis = useMemo(() => {
    const deck = buildDeck(rules.decks, [...player, ...dealer, ...removed]);
    return analyzeHand({ rules, playerCards: player, dealerCards: dealer, deck });
  }, [rules, player, dealer, removed]);

  const add = (rank: Rank): void => {
    if (target === 'player') {
      setPlayer((cards) => [...cards, rank]);
      // The dealer upcard first, then two player cards is the fastest order to type.
      return;
    }
    if (target === 'dealer') {
      setDealer((cards) => [...cards, rank]);
      setTarget('player');
      return;
    }
    setRemoved((cards) => [...cards, rank]);
  };

  const undo = (): void => {
    if (target === 'player') setPlayer((cards) => cards.slice(0, -1));
    else if (target === 'dealer') setDealer((cards) => cards.slice(0, -1));
    else setRemoved((cards) => cards.slice(0, -1));
  };

  const copyFromTable = (): void => {
    const table = useTable.getState();
    setPlayer([...(table.hands[0] ?? [])]);
    setDealer([...table.dealerCards]);
    setRemoved([...table.discarded, ...table.otherHands.flat()]);
    setTarget('player');
  };

  const playerValue = evaluateHand(player);

  return (
    <div className="space-y-3 pb-[220px]">
      <Card title={t('calc.title')}>
        <Segmented
          value={target}
          onChange={setTarget}
          options={[
            { value: 'dealer', label: t('calc.dealerCards') },
            { value: 'player', label: t('calc.playerCards') },
            { value: 'removed', label: t('calc.removed') },
          ]}
        />

        <div className="mt-3 space-y-2">
          <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--hairline)', background: 'var(--surface-2)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-secondary">{t('calc.dealerCards')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dealer.map((rank, index) => (
                <PlayingCard key={index} rank={rank} size="sm" />
              ))}
              {dealer.length === 0 && <CardSlot size="sm" />}
            </div>
          </div>

          <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--hairline)', background: 'var(--surface-2)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-secondary">{t('calc.playerCards')}</span>
              {player.length > 0 && (
                <span className="tabular rounded-lg px-2 py-0.5 text-[12px] font-bold" style={{ background: 'var(--surface-1)' }}>
                  {describeHand(playerValue)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {player.map((rank, index) => (
                <PlayingCard key={index} rank={rank} size="sm" />
              ))}
              {player.length < 2 && <CardSlot size="sm" />}
            </div>
          </div>

          <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--hairline)', background: 'var(--surface-2)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-secondary">{t('calc.removed')}</span>
              <span className="tabular text-[12px] text-ink-muted">{removed.length}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {removed.slice(-24).map((rank, index) => (
                <PlayingCard key={index} rank={rank} size="xs" dimmed />
              ))}
              {removed.length === 0 && <span className="hint">{t('common.empty')}</span>}
            </div>
          </div>
        </div>
      </Card>

      <RecommendationCard analysis={analysis} t={t} numberFormat={numberFormat} />
      <ProbabilityPanel analysis={analysis} t={t} numberFormat={numberFormat} />
      <ActionTable analysis={analysis} t={t} numberFormat={numberFormat} />
      <NextCardPanel analysis={analysis} t={t} numberFormat={numberFormat} />
      <DeckTrackerPanel analysis={analysis} t={t} compact />
      {advanced && <AdvancedPanel analysis={analysis} t={t} numberFormat={numberFormat} />}

      <div
        className="fixed inset-x-0 z-30 border-t px-3 pb-[calc(64px+var(--tg-safe-bottom))] pt-2"
        style={{ bottom: 0, background: 'var(--surface-1)', borderColor: 'var(--hairline)' }}
      >
        <CardKeypad onPick={add} counts={analysis.deck.counts} />
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="ghost" className="flex-1" onClick={undo}>
            {t('common.undo')}
          </Button>
          <Button size="sm" variant="ghost" className="flex-1" onClick={copyFromTable}>
            {t('calc.useTable')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="flex-1"
            onClick={() => {
              setPlayer([]);
              setDealer([]);
              setRemoved([]);
              setTarget('dealer');
            }}
          >
            {t('calc.clear')}
          </Button>
        </div>
      </div>
    </div>
  );
}
