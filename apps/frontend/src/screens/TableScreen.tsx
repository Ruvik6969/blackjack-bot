import { useEffect, useMemo, useState } from 'react';
import { ACTIONS, describeRules, evaluateHand, isPair, type Action, type Rank } from '@bja/engine';
import { CardKeypad, CardSlot, PlayingCard } from '@/components/cards';
import {
  ActionTable,
  AdvancedPanel,
  CountPanel,
  DeckTrackerPanel,
  NextCardPanel,
  ProbabilityPanel,
  RecommendationCard,
} from '@/components/panels';
import { Button, Card, Chip, NumberField, Row, Sheet } from '@/components/ui';
import { useT, useTableAnalysis } from '@/hooks/useApp';
import { actionKey, describeHandLocalised, formatEv, pluralise } from '@/lib/format';
import type { Translate } from '@/lib/i18n';
import { useSession, type HandResult } from '@/store/session';
import { useSettings } from '@/store/settings';
import { useTable, type FocusTarget } from '@/store/table';
import { confirmDialog, hapticNotify } from '@/telegram/sdk';

function focusKey(focus: FocusTarget): string {
  return focus.kind === 'dealer' ? 'dealer' : `${focus.kind}:${focus.index}`;
}

function sameFocus(a: FocusTarget, b: FocusTarget): boolean {
  return focusKey(a) === focusKey(b);
}

function HandRow({
  label,
  cards,
  focused,
  onFocus,
  onRemove,
  showTotal = true,
  minSlots = 2,
  t,
}: {
  label: string;
  cards: Rank[];
  focused: boolean;
  onFocus: () => void;
  onRemove?: () => void;
  showTotal?: boolean;
  minSlots?: number;
  t: Translate;
}) {
  const value = evaluateHand(cards);
  const slots = Math.max(0, minSlots - cards.length);

  // The focused hand is where the next tapped card lands, so it gets a lit border and
  // a soft glow — with several hands on screen that has to be unmistakable.
  const badgeBackground = value.bust
    ? 'var(--status-critical)'
    : value.blackjack
      ? 'linear-gradient(180deg, var(--accent-soft), var(--accent))'
      : 'var(--surface-1)';
  const badgeColour = value.bust || value.blackjack ? 'var(--accent-contrast)' : 'var(--text-primary)';

  return (
    <button
      onClick={onFocus}
      className="w-full rounded-2xl border p-3 text-left transition-all duration-200"
      style={{
        background: focused
          ? 'linear-gradient(180deg, var(--surface-3), var(--surface-2))'
          : 'var(--surface-2)',
        borderColor: focused ? 'var(--accent)' : 'var(--hairline)',
        boxShadow: focused ? '0 0 0 1px var(--accent), 0 8px 24px -12px var(--accent-glow)' : 'var(--elev-1)',
      }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink-secondary">{label}</span>
        <span className="flex items-center gap-2">
          {showTotal && cards.length > 0 && (
            <span
              className="tabular rounded-lg px-2.5 py-1 text-[12px] font-bold"
              style={{
                background: badgeBackground,
                color: value.bust ? '#fff' : badgeColour,
              }}
            >
              {describeHandLocalised(value, t)}
            </span>
          )}
          {onRemove && cards.length > 0 && (
            <span
              role="button"
              aria-label={t('common.undo')}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[15px] leading-none text-ink-muted"
              style={{ background: 'var(--surface-1)' }}
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
            >
              ⌫
            </span>
          )}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {cards.map((rank, index) => (
          <PlayingCard key={`${rank}-${index}`} rank={rank} size="sm" />
        ))}
        {Array.from({ length: slots }).map((_, index) => (
          <CardSlot key={`slot-${index}`} size="sm" />
        ))}
      </div>
    </button>
  );
}

export function TableScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const t = useT();
  const rules = useSettings((state) => state.rules);
  const advanced = useSettings((state) => state.advanced);
  const numberFormat = useSettings((state) => state.numberFormat);
  const showCounting = useSettings((state) => state.showCounting);
  const saveHistory = useSettings((state) => state.saveHistory);
  const otherPlayers = useSettings((state) => state.otherPlayers);
  const panels = useSettings((state) => state.panels);
  const showActionCodes = useSettings((state) => state.showActionCodes);
  const language = useSettings((state) => state.language);

  const table = useTable();
  const { analysis, deckInvalid, count, activeHandIndex } = useTableAnalysis();
  const addHand = useSession((state) => state.addHand);

  const [resultOpen, setResultOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  /*
   * What the player actually did, which is not the same thing as what was recommended.
   * Recording the recommendation as the action taken would make every hand in the
   * history look like it followed the maths, and the "followed / deviated" split — the
   * whole reason the history exists — could never show anything else.
   */
  const recommended = analysis.recommendation?.action ?? null;
  const [actionTaken, setActionTaken] = useState<Action | null>(null);

  // Default to the recommendation each time the sheet opens, so the common case is one tap.
  useEffect(() => {
    if (resultOpen) setActionTaken(recommended);
  }, [resultOpen, recommended]);

  const availableActions = useMemo(
    () => ACTIONS.filter((action) => analysis.actions.some((item) => item.action === action && item.available)),
    [analysis.actions],
  );

  const dealerFocused = table.focus.kind === 'dealer';
  const canSplit = useMemo(() => {
    const hand = table.hands[activeHandIndex] ?? [];
    return isPair(hand) && table.splitsUsed < rules.maxSplits;
  }, [table.hands, table.splitsUsed, activeHandIndex, rules.maxSplits]);

  const recordResult = (result: HandResult): void => {
    const hand = table.hands[activeHandIndex] ?? [];
    const bet = table.bet;
    const payout =
      result === 'win'
        ? bet
        : result === 'blackjack'
          ? bet * rules.blackjackPayout
          : result === 'lose'
            ? -bet
            : result === 'surrender'
              ? -bet / 2
              : 0;
    addHand({
      playerCards: hand.join(','),
      dealerCards: table.dealerCards.join(','),
      action: actionTaken ?? recommended ?? 'none',
      recommended,
      result,
      bet,
      payout,
      ev: analysis.summary?.ev ?? 0,
      trueCount: count?.trueCount ?? null,
      rules,
      detail: {
        playerTotal: analysis.player.total,
        playerSoft: analysis.player.soft,
        dealerBust: analysis.dealer.bustProbability,
        win: analysis.summary?.win ?? 0,
        push: analysis.summary?.push ?? 0,
        lose: analysis.summary?.lose ?? 0,
        bustNextCard: analysis.nextCard.bust,
        decksRemaining: analysis.deck.decksRemaining,
        actions: analysis.actions
          .filter((action) => action.available)
          .map((action) => ({
            action: action.action,
            ev: action.ev,
            win: action.win,
            push: action.push,
            lose: action.lose,
          })),
      },
    });
    hapticNotify('success');
    setResultOpen(false);
    table.nextRound();
    setToast(t('table.saved'));
    window.setTimeout(() => setToast(null), 1800);
  };

  return (
    <div className="space-y-3 pb-[240px]">
      <Card
        title={t('table.title')}
        subtitle={describeRules(rules)}
        right={
          <Button size="sm" variant="ghost" onClick={onOpenSettings}>
            {t('rules.title')}
          </Button>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          <Chip onClick={onOpenSettings}>{pluralise(t, language, 'decks', rules.decks)}</Chip>
          <Chip onClick={onOpenSettings}>{rules.hitSoft17 ? 'H17' : 'S17'}</Chip>
          <Chip onClick={onOpenSettings}>
            {rules.blackjackPayout === 1.5 ? '3:2' : rules.blackjackPayout === 1.2 ? '6:5' : '1:1'}
          </Chip>
          {rules.doubleAfterSplit && <Chip onClick={onOpenSettings}>DAS</Chip>}
          {rules.surrender !== 'none' && <Chip onClick={onOpenSettings}>{t('rules.surrender')}</Chip>}
          {!rules.peek && <Chip onClick={onOpenSettings}>ENHC</Chip>}
        </div>
      </Card>

      {deckInvalid.length > 0 && (
        <div
          className="rounded-2xl border p-3 text-[13px]"
          style={{ borderColor: 'var(--status-critical)', background: 'var(--surface-2)' }}
        >
          {t('table.invalidCards')}: {deckInvalid.join(', ')}
        </div>
      )}

      <div className="space-y-2">
        <HandRow
          label={t('table.dealer')}
          cards={table.dealerCards}
          focused={dealerFocused}
          onFocus={() => table.setFocus({ kind: 'dealer' })}
          onRemove={() => table.removeLast({ kind: 'dealer' })}
          minSlots={1}
          t={t}
        />

        {table.hands.map((hand, index) => (
          <HandRow
            key={`hand-${index}`}
            label={table.hands.length > 1 ? `${t('table.you')} · ${t('table.handOf', { n: index + 1 })}` : t('table.you')}
            cards={hand}
            focused={table.focus.kind === 'hand' && table.focus.index === index}
            onFocus={() => table.setFocus({ kind: 'hand', index })}
            onRemove={() => table.removeLast({ kind: 'hand', index })}
            t={t}
          />
        ))}

        {otherPlayers > 0 &&
          table.otherHands.map((hand, index) => (
            <HandRow
              key={`other-${index}`}
              label={`${t('table.player')} ${index + 2}`}
              cards={hand}
              focused={table.focus.kind === 'other' && table.focus.index === index}
              onFocus={() => table.setFocus({ kind: 'other', index })}
              onRemove={() => table.removeLast({ kind: 'other', index })}
              minSlots={0}
              showTotal={false}
              t={t}
            />
          ))}
      </div>

      <RecommendationCard analysis={analysis} t={t} numberFormat={numberFormat} showCodes={showActionCodes} />
      {panels.probabilities && <ProbabilityPanel analysis={analysis} t={t} numberFormat={numberFormat} />}
      {panels.actions && <ActionTable analysis={analysis} t={t} numberFormat={numberFormat} />}
      {panels.nextCard && <NextCardPanel analysis={analysis} t={t} numberFormat={numberFormat} />}
      {panels.deck && <DeckTrackerPanel analysis={analysis} t={t} compact />}
      {showCounting && <CountPanel count={count} t={t} advanced={advanced} />}
      {advanced && <AdvancedPanel analysis={analysis} t={t} numberFormat={numberFormat} />}

      {/* Sticky input dock: focus chips, keypad and round controls. */}
      <div
        className="fixed inset-x-0 z-30 border-t px-3 pb-[calc(64px+var(--tg-safe-bottom))] pt-2"
        style={{ bottom: 0, background: 'var(--surface-1)', borderColor: 'var(--hairline)' }}
      >
        <div className="scroll-x mb-2 flex items-center gap-1.5">
          <Chip active={dealerFocused} onClick={() => table.setFocus({ kind: 'dealer' })}>
            {t('table.dealer')}
          </Chip>
          {table.hands.map((_, index) => (
            <Chip
              key={index}
              active={sameFocus(table.focus, { kind: 'hand', index })}
              onClick={() => table.setFocus({ kind: 'hand', index })}
            >
              {table.hands.length > 1 ? `${t('table.you')} ${index + 1}` : t('table.you')}
            </Chip>
          ))}
          {table.otherHands.map((_, index) => (
            <Chip
              key={`o-${index}`}
              active={sameFocus(table.focus, { kind: 'other', index })}
              onClick={() => table.setFocus({ kind: 'other', index })}
            >
              {`P${index + 2}`}
            </Chip>
          ))}
          {canSplit && (
            <Chip onClick={() => table.splitHand()} tone="var(--series-4)" active>
              {t('action.split')}
            </Chip>
          )}
        </div>

        <CardKeypad onPick={(rank) => table.addCard(rank)} counts={analysis.deck.counts} />

        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => table.undo()} className="flex-1">
            {t('common.undo')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => table.nextRound()} className="flex-1">
            {t('table.newRound')}
          </Button>
          <Button size="sm" variant="primary" onClick={() => setResultOpen(true)} className="flex-[1.4]">
            {t('table.recordResult')}
          </Button>
        </div>
      </div>

      {toast && (
        <div
          className="animate-fade-up fixed inset-x-4 z-50 rounded-2xl px-4 py-3 text-center text-[14px] font-semibold"
          style={{ bottom: 'calc(300px + var(--tg-safe-bottom))', background: 'var(--surface-3)' }}
        >
          {toast}
        </div>
      )}

      <Sheet open={resultOpen} onClose={() => setResultOpen(false)} title={t('table.recordResult')}>
        {!saveHistory && <p className="hint mb-3">{t('settings.saveHistory')}: {t('common.off')}</p>}
        <Row label={t('table.bet')}>
          <NumberField value={table.bet} onChange={(value) => table.setBet(value)} min={0} step={5} />
        </Row>

        {availableActions.length > 0 && (
          <div className="mt-2">
            <div className="text-[15px]">{t('table.whatYouDid')}</div>
            <p className="hint mt-1">{t('table.whatYouDidHint')}</p>
            <div className="scroll-x mt-2.5 flex gap-1.5">
              {availableActions.map((action) => (
                <Chip key={action} active={actionTaken === action} onClick={() => setActionTaken(action)}>
                  {t(actionKey(action))}
                  {action === recommended ? ' ★' : ''}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="primary" onClick={() => recordResult('win')}>
            {t('table.result.win')}
          </Button>
          <Button variant="danger" onClick={() => recordResult('lose')}>
            {t('table.result.lose')}
          </Button>
          <Button onClick={() => recordResult('push')}>{t('table.result.push')}</Button>
          <Button onClick={() => recordResult('blackjack')}>{t('table.result.blackjack')}</Button>
          <Button className="col-span-2" onClick={() => recordResult('surrender')}>
            {t('table.result.surrender')}
          </Button>
        </div>
        <p className="hint mt-3">
          {t('probs.ev')}: {formatEv(analysis.summary?.ev ?? 0)}
        </p>
        <Button
          className="mt-3"
          size="lg"
          variant="ghost"
          onClick={() => {
            void confirmDialog(t('deck.resetConfirm')).then((confirmed) => {
              if (confirmed) {
                table.resetShoe();
                setResultOpen(false);
              }
            });
          }}
        >
          {t('table.newShoe')}
        </Button>
      </Sheet>
    </div>
  );
}
