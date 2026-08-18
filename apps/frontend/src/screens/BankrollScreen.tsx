import { useMemo } from 'react';
import { analyseBankroll, BLACKJACK_SD_PER_HAND } from '@bja/engine';
import { Card, NumberField, Row, Segmented, StatTile } from '@/components/ui';
import { useT } from '@/hooks/useApp';
import type { TranslationKey } from '@/lib/i18n';
import { formatProbability, formatSignedMoney } from '@/lib/format';
import { useSettings } from '@/store/settings';

const SESSION_LENGTH = 500;

export function BankrollScreen() {
  const t = useT();
  const bankroll = useSettings((state) => state.bankroll);
  const setBankroll = useSettings((state) => state.setBankroll);
  const numberFormat = useSettings((state) => state.numberFormat);

  const analysis = useMemo(
    () =>
      analyseBankroll({
        bankroll: bankroll.current,
        baseBet: bankroll.baseBet,
        minBet: bankroll.minBet,
        maxBet: bankroll.maxBet,
        edge: bankroll.edge,
        strategy: bankroll.strategy,
        percentage: bankroll.percentage,
        kellyFraction: bankroll.kellyFraction,
        sdPerHand: BLACKJACK_SD_PER_HAND,
      }),
    [bankroll],
  );

  const session = analysis.session(SESSION_LENGTH);

  return (
    <div className="space-y-3 pb-6">
      <Card title={t('bankroll.title')}>
        <Row label={t('bankroll.starting')}>
          <NumberField value={bankroll.starting} onChange={(value) => setBankroll({ starting: value })} step={100} />
        </Row>
        <Row label={t('bankroll.current')}>
          <NumberField value={bankroll.current} onChange={(value) => setBankroll({ current: value })} step={100} />
        </Row>
        <Row label={t('bankroll.baseBet')}>
          <NumberField value={bankroll.baseBet} onChange={(value) => setBankroll({ baseBet: value })} step={5} min={1} />
        </Row>
        <Row label={t('bankroll.minBet')}>
          <NumberField value={bankroll.minBet} onChange={(value) => setBankroll({ minBet: value })} step={5} min={1} />
        </Row>
        <Row label={t('bankroll.maxBet')}>
          <NumberField value={bankroll.maxBet} onChange={(value) => setBankroll({ maxBet: value })} step={50} min={1} />
        </Row>
      </Card>

      <Card title={t('bankroll.strategy')}>
        <Segmented
          value={bankroll.strategy}
          onChange={(value) => setBankroll({ strategy: value })}
          size="sm"
          options={[
            { value: 'flat', label: t('bankroll.strategy.flat') },
            { value: 'percentage', label: t('bankroll.strategy.percentage') },
            { value: 'kelly', label: t('bankroll.strategy.kelly') },
          ]}
        />
        {bankroll.strategy === 'percentage' && (
          <Row label={t('bankroll.percentage')}>
            <NumberField
              value={Number((bankroll.percentage * 100).toFixed(2))}
              onChange={(value) => setBankroll({ percentage: value / 100 })}
              step={0.25}
              min={0.05}
              max={20}
              suffix="%"
            />
          </Row>
        )}
        {bankroll.strategy === 'kelly' && (
          <Row label={t('bankroll.kellyFraction')}>
            <NumberField
              value={bankroll.kellyFraction}
              onChange={(value) => setBankroll({ kellyFraction: value })}
              step={0.1}
              min={0.1}
              max={2}
            />
          </Row>
        )}
        <Row label={t('bankroll.edge')} hint={t('bankroll.edgeHint')}>
          <NumberField
            value={Number((bankroll.edge * 100).toFixed(3))}
            onChange={(value) => setBankroll({ edge: value / 100 })}
            step={0.1}
            min={-5}
            max={5}
            suffix="%"
          />
        </Row>
      </Card>

      <Card title={t('bankroll.recommended')}>
        <div className="grid grid-cols-2 gap-2">
          <StatTile label={t('bankroll.recommended')} value={analysis.recommendedBet.toFixed(2)} tone="accent" />
          <StatTile label={t('bankroll.units')} value={analysis.units.toFixed(0)} />
          <StatTile
            label={t('bankroll.kellyOptimal')}
            value={`${(analysis.kellyOptimal * 100).toFixed(2)}%`}
            tone={analysis.kellyOptimal > 0 ? 'good' : 'bad'}
          />
          <StatTile
            label={t('bankroll.riskOfRuin')}
            value={formatProbability(analysis.riskOfRuin, numberFormat)}
            tone={analysis.riskOfRuin > 0.05 ? 'bad' : 'good'}
          />
          <StatTile
            label={t('bankroll.evPerHand')}
            value={formatSignedMoney(analysis.evPerHand, 2)}
            tone={analysis.evPerHand >= 0 ? 'good' : 'bad'}
          />
          <StatTile label={t('bankroll.sdPerHand')} value={analysis.sdPerHandCurrency.toFixed(2)} />
          <StatTile
            label={t('bankroll.n0')}
            value={Number.isFinite(analysis.n0) ? Math.round(analysis.n0).toLocaleString() : '∞'}
          />
          <StatTile label={t('advanced.variance')} value={analysis.variancePerHand.toFixed(3)} />
        </div>

        {analysis.warnings.length > 0 && (
          <ul className="mt-3 space-y-2">
            {analysis.warnings.map((warning) => (
              <li
                key={warning}
                className="rounded-xl border p-2 text-[13px]"
                style={{ borderColor: 'var(--status-warning)', color: 'var(--text-secondary)' }}
              >
                ⚠ {t(`warn.${warning}` as TranslationKey)}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('bankroll.session', { n: SESSION_LENGTH })}>
        <div className="grid grid-cols-2 gap-2">
          <StatTile
            label={t('bankroll.expected')}
            value={formatSignedMoney(session.expected, 0)}
            tone={session.expected >= 0 ? 'good' : 'bad'}
          />
          <StatTile label={t('advanced.sd')} value={session.standardDeviation.toFixed(0)} />
        </div>
        <p className="mt-3 text-[14px] text-ink-secondary">
          {t('bankroll.range')}{' '}
          <span className="tabular font-semibold">
            {formatSignedMoney(session.low95, 0)} … {formatSignedMoney(session.high95, 0)}
          </span>
        </p>
        <p className="hint mt-3">{t('bankroll.disclaimer')}</p>
      </Card>
    </div>
  );
}
