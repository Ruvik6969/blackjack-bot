import { RANKS, rankLabel, type Action, type HandAnalysis, type CountingReading, type Rank } from '@bja/engine';
import { BarChart } from '@/components/charts';
import { Card, Meter, StatTile } from '@/components/ui';
import {
  actionCodeKey,
  actionExplainKey,
  formatCount,
  formatEv,
  formatProbability,
  type NumberFormat,
} from '@/lib/format';
import type { Translate, TranslationKey } from '@/lib/i18n';

/**
 * Action colours come from the validated three-hue set plus two non-hue treatments.
 * Every place an action colour appears, the action is also written out in words —
 * colour never carries the meaning on its own.
 */
export const ACTION_COLOUR: Record<Action, string> = {
  hit: 'var(--series-2)',
  stand: 'var(--series-1)',
  double: 'var(--series-3)',
  split: 'var(--series-4)',
  surrender: 'var(--series-neutral)',
};

const ACTION_LABEL: Record<Action, TranslationKey> = {
  hit: 'action.hit',
  stand: 'action.stand',
  double: 'action.double',
  split: 'action.split',
  surrender: 'action.surrender',
};

export function RecommendationCard({
  analysis,
  t,
  numberFormat,
  showCodes = true,
}: {
  analysis: HandAnalysis;
  t: Translate;
  numberFormat: NumberFormat;
  /** Show the Latin table-talk code (HIT, STAND) beside the translated name. */
  showCodes?: boolean;
}) {
  const recommendation = analysis.recommendation;

  if (!recommendation) {
    const message = analysis.player.blackjack
      ? t('recommend.blackjack')
      : analysis.player.bust
        ? t('recommend.bust')
        : t('recommend.needCards');
    return (
      <Card>
        <h2 className="section-title">{t('recommend.title')}</h2>
        <p className="mt-3 text-[15px] text-ink-secondary">{message}</p>
        {analysis.summary && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <StatTile label={t('probs.ev')} value={formatEv(analysis.summary.ev)} tone={analysis.summary.ev >= 0 ? 'good' : 'bad'} />
            <StatTile label={t('probs.win')} value={formatProbability(analysis.summary.win, numberFormat)} />
          </div>
        )}
      </Card>
    );
  }

  const colour = ACTION_COLOUR[recommendation.action];
  const marginal = recommendation.margin < 0.01;

  /*
   * The headline card is tinted with the action's own colour rather than the app
   * accent. It is the one thing on the screen the user came for, so it gets the
   * biggest type, its own hue and a soft glow — everything else stays neutral so
   * this stays the only element competing for attention.
   */
  return (
    <Card className="animate-fade-up relative overflow-hidden">
      {/*
        The tint is layered over the normal card gradient rather than replacing it,
        so the card keeps its raised edge in every theme.
      */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(120% 100% at 0% 0%, ${colour}22, transparent 60%)` }}
      />
      <div className="relative">
        <h2 className="section-title">{t('recommend.title')}</h2>

        <div className="mt-3 flex items-center gap-3">
          <span
            className="h-14 w-1.5 shrink-0 rounded-full"
            style={{ background: colour, boxShadow: `0 0 14px ${colour}66` }}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span
                className="text-[32px] font-black leading-none tracking-[-0.03em]"
                style={{ color: colour }}
              >
                {t(ACTION_LABEL[recommendation.action])}
              </span>
              {showCodes && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-black tracking-[0.08em]"
                  style={{ background: `${colour}22`, color: colour }}
                >
                  {t(actionCodeKey(recommendation.action))}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[13px] text-ink-secondary">
              {t(actionExplainKey(recommendation.action))}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <StatTile
            label={t('probs.ev')}
            value={formatEv(recommendation.ev)}
            tone={recommendation.ev >= 0 ? 'good' : 'bad'}
          />
          {analysis.summary && (
            <>
              <StatTile label={t('probs.win')} value={formatProbability(analysis.summary.win, numberFormat)} />
              <StatTile label={t('probs.lose')} value={formatProbability(analysis.summary.lose, numberFormat)} />
            </>
          )}
        </div>

        <p className="mt-3 text-[13px] text-ink-secondary">
          {recommendation.runnerUp
            ? t('recommend.margin', {
                action: t(ACTION_LABEL[recommendation.runnerUp]),
                value: formatEv(recommendation.margin),
              })
            : t('recommend.onlyOption')}
          {marginal && recommendation.runnerUp ? ` · ${t('recommend.close')}` : ''}
        </p>
        <p className="hint mt-2">{t('recommend.basis')}</p>
      </div>
    </Card>
  );
}

export function ProbabilityPanel({
  analysis,
  t,
  numberFormat,
}: {
  analysis: HandAnalysis;
  t: Translate;
  numberFormat: NumberFormat;
}) {
  const summary = analysis.summary;
  return (
    <Card title={t('probs.title')} subtitle={t('common.exact')}>
      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <StatTile label={t('probs.ev')} value={formatEv(summary.ev)} tone={summary.ev >= 0 ? 'good' : 'bad'} />
            <StatTile
              label={t('probs.bust')}
              value={formatProbability(analysis.nextCard.bust, numberFormat)}
              tone={analysis.nextCard.bust > 0.5 ? 'bad' : 'default'}
            />
          </div>
          <div className="mt-3">
            <Meter label={t('probs.win')} value={summary.win} display={formatProbability(summary.win, numberFormat)} colour="var(--series-1)" />
            <Meter label={t('probs.push')} value={summary.push} display={formatProbability(summary.push, numberFormat)} colour="var(--series-neutral)" />
            <Meter label={t('probs.lose')} value={summary.lose} display={formatProbability(summary.lose, numberFormat)} colour="var(--series-negative)" />
          </div>
        </>
      ) : (
        <p className="hint">{t('recommend.needCards')}</p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <StatTile label={t('probs.dealerBust')} value={formatProbability(analysis.dealer.bustProbability, numberFormat)} />
        <StatTile
          label={t('probs.dealerBlackjack')}
          value={formatProbability(analysis.dealer.blackjackProbability, numberFormat)}
        />
        <StatTile label={t('probs.twentyOne')} value={formatProbability(analysis.nextCard.twentyOne, numberFormat)} />
        <StatTile label={t('probs.improve')} value={formatProbability(analysis.nextCard.improve, numberFormat)} />
      </div>
    </Card>
  );
}

export function ActionTable({
  analysis,
  t,
  numberFormat,
}: {
  analysis: HandAnalysis;
  t: Translate;
  numberFormat: NumberFormat;
}) {
  const available = analysis.actions.filter((action) => action.available).sort((a, b) => b.ev - a.ev);
  const unavailable = analysis.actions.filter((action) => !action.available);
  if (available.length === 0) return null;

  return (
    <Card title={t('actions.title')}>
      <div className="scroll-x -mx-1">
        <table className="w-full min-w-[300px] border-collapse text-[13px]">
          <thead>
            <tr className="text-ink-muted">
              <th className="px-1 pb-2 text-left font-semibold">{t('actions.action')}</th>
              <th className="px-1 pb-2 text-right font-semibold">{t('probs.win')}</th>
              <th className="px-1 pb-2 text-right font-semibold">{t('probs.lose')}</th>
              <th className="px-1 pb-2 text-right font-semibold">{t('probs.push')}</th>
              <th className="px-1 pb-2 text-right font-semibold">{t('actions.ev')}</th>
            </tr>
          </thead>
          <tbody>
            {available.map((action, index) => (
              <tr key={action.action} className="border-t" style={{ borderColor: 'var(--hairline)' }}>
                <td className="px-1 py-2">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: ACTION_COLOUR[action.action] }} />
                    <span className={`font-semibold ${index === 0 ? 'text-ink' : 'text-ink-secondary'}`}>
                      {t(ACTION_LABEL[action.action])}
                    </span>
                  </span>
                </td>
                <td className="tabular px-1 py-2 text-right">
                  {action.action === 'surrender' ? '—' : formatProbability(action.win, numberFormat)}
                </td>
                <td className="tabular px-1 py-2 text-right">
                  {action.action === 'surrender' ? '—' : formatProbability(action.lose, numberFormat)}
                </td>
                <td className="tabular px-1 py-2 text-right">
                  {action.action === 'surrender' ? '—' : formatProbability(action.push, numberFormat)}
                </td>
                <td
                  className="tabular px-1 py-2 text-right font-bold"
                  style={{ color: action.ev >= 0 ? 'var(--status-good)' : 'var(--status-critical)' }}
                >
                  {formatEv(action.ev)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {available.some((action) => action.action === 'split') && (
        <p className="hint mt-2">
          {t('action.split')}: {t('actions.perHand')}
        </p>
      )}
      {unavailable.length > 0 && (
        <ul className="mt-3 space-y-1">
          {unavailable.map((action) => (
            <li key={action.action} className="text-[12px] text-ink-muted">
              <span className="font-semibold">{t(ACTION_LABEL[action.action])}</span> —{' '}
              {t(`reason.${action.unavailableReason ?? 'no-decision'}` as TranslationKey)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function NextCardPanel({
  analysis,
  t,
  numberFormat,
}: {
  analysis: HandAnalysis;
  t: Translate;
  numberFormat: NumberFormat;
}) {
  const data = RANKS.map((rank) => ({
    key: rank,
    label: rankLabel(rank),
    value: analysis.deck.nextRank[rank],
  }));
  return (
    <Card title={t('next.title')} subtitle={t('next.subtitle')}>
      <BarChart
        data={data}
        formatValue={(value) => `${(value * 100).toFixed(1)}`}
        ariaLabel={t('next.title')}
      />
      <div className="mt-2 grid grid-cols-3 gap-2">
        <StatTile label={t('probs.bust')} value={formatProbability(analysis.nextCard.bust, numberFormat)} />
        <StatTile label={t('probs.improve')} value={formatProbability(analysis.nextCard.improve, numberFormat)} />
        <StatTile label={t('probs.blackjackChance')} value={formatProbability(analysis.deck.naturalProbability, numberFormat)} />
      </div>
    </Card>
  );
}

export function DeckTrackerPanel({
  analysis,
  t,
  compact = false,
}: {
  analysis: HandAnalysis;
  t: Translate;
  compact?: boolean;
}) {
  const deck = analysis.deck;
  const perDeck = 4 * deck.decks;
  return (
    <Card title={t('deck.title')}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={t('deck.remainingCards')} value={deck.remaining} sub={`/ ${deck.totalCards}`} />
        <StatTile label={t('deck.decksLeft')} value={deck.decksRemaining.toFixed(2)} />
        <StatTile label={t('deck.used')} value={`${(deck.penetration * 100).toFixed(1)}%`} />
        <StatTile
          label={t('deck.balance')}
          value={
            deck.nextRank.T + deck.nextRank.J + deck.nextRank.Q + deck.nextRank.K > 0.3077 + 0.02
              ? t('deck.rich')
              : deck.nextRank.T + deck.nextRank.J + deck.nextRank.Q + deck.nextRank.K < 0.3077 - 0.02
                ? t('deck.poor')
                : t('deck.neutral')
          }
        />
      </div>

      <div className="mt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="section-title">{t('deck.remaining')}</span>
          <span className="hint">{t('deck.penetration')} {(deck.penetration * 100).toFixed(0)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}>
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${(1 - deck.penetration) * 100}%`, background: 'var(--series-1)' }}
          />
        </div>
      </div>

      {!compact && (
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {RANKS.map((rank) => {
            const left = deck.counts[rank];
            const share = perDeck > 0 ? left / perDeck : 0;
            return (
              <div
                key={rank}
                className="rounded-xl border p-1.5 text-center"
                style={{
                  borderColor: 'var(--hairline)',
                  background: `color-mix(in srgb, var(--series-1) ${Math.round(share * 26)}%, var(--surface-2))`,
                }}
              >
                <div className="text-[12px] font-bold text-ink-secondary">{rankLabel(rank)}</div>
                <div className="tabular text-[15px] font-bold">{left}</div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function CountPanel({
  count,
  t,
  advanced,
}: {
  count: CountingReading | null;
  t: Translate;
  advanced: boolean;
}) {
  if (!count) {
    return (
      <Card title={t('count.title')}>
        <p className="hint">{t('count.disabled')}</p>
      </Card>
    );
  }
  const trueCount = count.trueCount;
  const tone = trueCount === null ? 'default' : trueCount >= 2 ? 'good' : trueCount <= -2 ? 'bad' : 'default';
  return (
    <Card title={t('count.title')} subtitle={count.system}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={t('count.running')} value={formatCount(count.runningCount, 0)} />
        <StatTile
          label={t('count.true')}
          value={trueCount === null ? '—' : formatCount(trueCount, 1)}
          tone={tone as 'default' | 'good' | 'bad'}
        />
      </div>
      {advanced && (
        <div className="mt-2 grid grid-cols-1 gap-2">
          <StatTile label={t('count.decksRemaining')} value={count.decksRemaining.toFixed(2)} />
        </div>
      )}
      <p className="hint mt-3">{t(`assess.${count.assessment}` as TranslationKey)}</p>
      {!count.balanced && <p className="hint mt-1">{t('count.unbalanced')}</p>}
    </Card>
  );
}

export function AdvancedPanel({
  analysis,
  t,
  numberFormat,
}: {
  analysis: HandAnalysis;
  t: Translate;
  numberFormat: NumberFormat;
}) {
  const composition: Rank[] = [...RANKS];
  return (
    <Card title={t('advanced.title')} subtitle={t('common.exact')}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={t('advanced.nodes')} value={analysis.nodes.toLocaleString()} />
        <StatTile label={t('advanced.elapsed')} value={`${analysis.elapsedMs} ms`} />
        <StatTile
          label={t('advanced.insuranceEv')}
          value={analysis.insurance.available ? formatEv(analysis.insurance.ev) : '—'}
          tone={analysis.insurance.available ? (analysis.insurance.ev > 0 ? 'good' : 'bad') : 'default'}
        />
        <StatTile
          label={t('probs.dealerBlackjack')}
          value={formatProbability(analysis.dealer.blackjackProbability, numberFormat)}
        />
      </div>
      {analysis.insurance.available && (
        <p className="hint mt-2">
          {analysis.insurance.ev > 0 ? t('advanced.insuranceTake') : t('advanced.insuranceSkip')}
        </p>
      )}
      <div className="mt-3">
        <span className="section-title">{t('advanced.composition')}</span>
        <div className="scroll-x mt-2">
          <table className="tabular w-full min-w-[300px] text-[12px]">
            <tbody>
              <tr>
                {composition.map((rank) => (
                  <td key={rank} className="px-1 py-1 text-center font-bold text-ink-secondary">
                    {rankLabel(rank)}
                  </td>
                ))}
              </tr>
              <tr>
                {composition.map((rank) => (
                  <td key={rank} className="px-1 py-1 text-center">
                    {analysis.deck.counts[rank]}
                  </td>
                ))}
              </tr>
              <tr>
                {composition.map((rank) => (
                  <td key={rank} className="px-1 py-1 text-center text-ink-muted">
                    {(analysis.deck.nextRank[rank] * 100).toFixed(1)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
