import { useState } from 'react';
import { describeRules, evaluateHand, type Rank } from '@bja/engine';
import { PlayingCard } from '@/components/cards';
import { ACTION_COLOUR } from '@/components/panels';
import { Button, Card, Empty, Meter, Sheet, StatTile } from '@/components/ui';
import { useT } from '@/hooks/useApp';
import { formatDateTime, formatEv, formatProbability, formatSignedMoney } from '@/lib/format';
import { useSession, type RecordedHand } from '@/store/session';
import { useSettings } from '@/store/settings';

const RESULT_COLOUR: Record<string, string> = {
  win: 'var(--series-1)',
  blackjack: 'var(--series-1)',
  push: 'var(--series-neutral)',
  lose: 'var(--series-negative)',
  surrender: 'var(--series-negative)',
};

function parseCards(value: string): Rank[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean) as Rank[];
}

export function HistoryScreen() {
  const t = useT();
  const language = useSettings((state) => state.language);
  const numberFormat = useSettings((state) => state.numberFormat);
  const hands = useSession((state) => state.hands);
  const removeHand = useSession((state) => state.removeHand);
  const [selected, setSelected] = useState<RecordedHand | null>(null);

  if (hands.length === 0) {
    return (
      <Card title={t('history.title')}>
        <Empty>{t('history.empty')}</Empty>
      </Card>
    );
  }

  return (
    <div className="space-y-2 pb-6">
      {hands.map((hand) => {
        const playerCards = parseCards(hand.playerCards);
        const dealerCards = parseCards(hand.dealerCards);
        const value = evaluateHand(playerCards);
        return (
          <button
            key={hand.id}
            onClick={() => setSelected(hand)}
            className="card-tight flex w-full items-center gap-3 text-left"
          >
            <span
              className="h-10 w-1 shrink-0 rounded-full"
              style={{ background: RESULT_COLOUR[hand.result] ?? 'var(--series-neutral)' }}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-1.5">
                {playerCards.slice(0, 5).map((rank, index) => (
                  <PlayingCard key={index} rank={rank} size="xs" />
                ))}
                <span className="tabular text-[12px] text-ink-muted">
                  {value.bust ? '>21' : value.total}
                </span>
                <span className="px-1 text-[12px] text-ink-muted">vs</span>
                {dealerCards.slice(0, 2).map((rank, index) => (
                  <PlayingCard key={`d-${index}`} rank={rank} size="xs" />
                ))}
              </span>
              <span className="text-[11px] text-ink-muted">{formatDateTime(hand.playedAt, language)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span
                className="tabular block text-[15px] font-bold"
                style={{ color: hand.payout > 0 ? 'var(--status-good)' : hand.payout < 0 ? 'var(--status-critical)' : 'var(--text-secondary)' }}
              >
                {formatSignedMoney(hand.payout)}
              </span>
              <span className="tabular block text-[11px] text-ink-muted">{formatEv(hand.ev, 2)}</span>
            </span>
          </button>
        );
      })}

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={t('history.detail')}>
        {selected && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className="hint mb-1">{t('history.yourCards')}</div>
                <div className="flex gap-1.5">
                  {parseCards(selected.playerCards).map((rank, index) => (
                    <PlayingCard key={index} rank={rank} size="sm" />
                  ))}
                </div>
              </div>
              <div>
                <div className="hint mb-1">{t('history.dealerCard')}</div>
                <div className="flex gap-1.5">
                  {parseCards(selected.dealerCards).map((rank, index) => (
                    <PlayingCard key={index} rank={rank} size="sm" />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <StatTile label={t('history.playedAt')} value={formatDateTime(selected.playedAt, language)} />
              <StatTile
                label={t('history.payout')}
                value={formatSignedMoney(selected.payout)}
                tone={selected.payout > 0 ? 'good' : selected.payout < 0 ? 'bad' : 'default'}
              />
              <StatTile label={t('table.bet')} value={selected.bet} />
              <StatTile label={t('probs.ev')} value={formatEv(selected.ev)} tone={selected.ev >= 0 ? 'good' : 'bad'} />
              {selected.trueCount !== null && (
                <StatTile label={t('count.true')} value={selected.trueCount.toFixed(1)} />
              )}
              <StatTile
                label={t('history.recommendedAction')}
                value={
                  <span style={{ color: ACTION_COLOUR[(selected.recommended ?? 'stand') as 'stand'] }}>
                    {(selected.recommended ?? '—').toUpperCase()}
                  </span>
                }
              />
            </div>

            {selected.detail && (
              <div className="rounded-2xl border p-3" style={{ borderColor: 'var(--hairline)' }}>
                <div className="section-title mb-2">{t('probs.title')}</div>
                <Meter
                  label={t('probs.win')}
                  value={selected.detail.win}
                  display={formatProbability(selected.detail.win, numberFormat)}
                  colour="var(--series-1)"
                />
                <Meter
                  label={t('probs.push')}
                  value={selected.detail.push}
                  display={formatProbability(selected.detail.push, numberFormat)}
                  colour="var(--series-neutral)"
                />
                <Meter
                  label={t('probs.lose')}
                  value={selected.detail.lose}
                  display={formatProbability(selected.detail.lose, numberFormat)}
                  colour="var(--series-negative)"
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <StatTile
                    label={t('probs.dealerBust')}
                    value={formatProbability(selected.detail.dealerBust, numberFormat)}
                  />
                  <StatTile
                    label={t('probs.bust')}
                    value={formatProbability(selected.detail.bustNextCard, numberFormat)}
                  />
                </div>

                {selected.detail.actions.length > 0 && (
                  <div className="scroll-x mt-3">
                    <table className="w-full min-w-[280px] text-[12px]">
                      <thead>
                        <tr className="text-ink-muted">
                          <th className="pb-1 text-left">{t('actions.action')}</th>
                          <th className="pb-1 text-right">{t('probs.win')}</th>
                          <th className="pb-1 text-right">{t('probs.lose')}</th>
                          <th className="pb-1 text-right">{t('actions.ev')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.detail.actions.map((action) => (
                          <tr key={action.action} className="border-t" style={{ borderColor: 'var(--hairline)' }}>
                            <td className="py-1.5 font-semibold">{action.action.toUpperCase()}</td>
                            <td className="tabular py-1.5 text-right">
                              {formatProbability(action.win, numberFormat)}
                            </td>
                            <td className="tabular py-1.5 text-right">
                              {formatProbability(action.lose, numberFormat)}
                            </td>
                            <td className="tabular py-1.5 text-right font-bold">{formatEv(action.ev)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <p className="hint">{describeRules(selected.rules)}</p>

            <Button
              size="lg"
              variant="danger"
              onClick={() => {
                removeHand(selected.id);
                setSelected(null);
              }}
            >
              {t('history.deleteOne')}
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
