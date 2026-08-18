import { RULE_PRESETS, describeRules } from '@bja/engine';
import { Button, Card, Chip, Divider, Row, Segmented, Slider, Stepper, Toggle } from '@/components/ui';
import { useT } from '@/hooks/useApp';
import { handsToCsv, useSession } from '@/store/session';
import { useSettings, type AccentId, type PanelSettings } from '@/store/settings';
import { confirmDialog, hapticSelection, setHapticsEnabled } from '@/telegram/sdk';
import { apiConfigured } from '@/api/client';
import { pluralise } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';

const APP_VERSION = '1.0.0';

/**
 * Accent swatches. The hex here is only for the picker dot — the app itself reads the
 * accent from the CSS custom properties that `[data-accent]` swaps, so there is no
 * second copy of the palette to keep in sync.
 */
const ACCENTS: { id: AccentId; swatch: string; key: TranslationKey }[] = [
  { id: 'blue', swatch: '#3987e5', key: 'settings.accent.blue' },
  { id: 'gold', swatch: '#d9a520', key: 'settings.accent.gold' },
  { id: 'emerald', swatch: '#17a06a', key: 'settings.accent.emerald' },
  { id: 'crimson', swatch: '#d8434f', key: 'settings.accent.crimson' },
  { id: 'violet', swatch: '#8b5cf6', key: 'settings.accent.violet' },
];

const PANELS: { id: keyof PanelSettings; key: TranslationKey }[] = [
  { id: 'probabilities', key: 'panel.probabilities' },
  { id: 'actions', key: 'panel.actions' },
  { id: 'nextCard', key: 'panel.nextCard' },
  { id: 'deck', key: 'panel.deck' },
];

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

export function SettingsScreen() {
  const t = useT();
  const settings = useSettings();
  const { rules } = settings;
  const hands = useSession((state) => state.hands);
  const clear = useSession((state) => state.clear);
  const sync = useSession((state) => state.sync);

  return (
    <div className="space-y-3 pb-6">
      {/*
        Preset names and descriptions are looked up by id rather than read off the
        engine's `preset.name`: the engine holds no user-facing prose, so the only
        place a Russian table name can live is the dictionary.
      */}
      <Card title={t('rules.preset')} subtitle={describeRules(rules)}>
        <div className="flex flex-wrap gap-1.5">
          {RULE_PRESETS.map((preset) => (
            <Chip
              key={preset.id}
              active={settings.presetId === preset.id}
              onClick={() => settings.applyPreset(preset.id)}
            >
              {t(`preset.${preset.id}` as TranslationKey)}
            </Chip>
          ))}
        </div>
        {settings.presetId && (
          <p className="hint mt-2">{t(`preset.${settings.presetId}.desc` as TranslationKey)}</p>
        )}
      </Card>

      <Card title={t('settings.table')} subtitle={t('rules.houseEdgeNote')}>
        <Row label={t('rules.decks')}>
          <Stepper value={rules.decks} min={1} max={8} onChange={(value) => settings.setRules({ decks: value })} />
        </Row>
        <Divider />
        <Row label={t('rules.soft17')}>
          <div className="w-[180px]">
            <Segmented
              size="sm"
              value={rules.hitSoft17 ? 'h17' : 's17'}
              onChange={(value) => settings.setRules({ hitSoft17: value === 'h17' })}
              options={[
                { value: 's17', label: 'S17' },
                { value: 'h17', label: 'H17' },
              ]}
            />
          </div>
        </Row>
        <Row label={t('rules.payout')}>
          <div className="w-[180px]">
            <Segmented
              size="sm"
              value={rules.blackjackPayout}
              onChange={(value) => settings.setRules({ blackjackPayout: value })}
              options={[
                { value: 1.5, label: '3:2' },
                { value: 1.2, label: '6:5' },
                { value: 1, label: '1:1' },
              ]}
            />
          </div>
        </Row>
        <Row label={t('rules.double')}>
          <div className="w-[190px]">
            <Segmented
              size="sm"
              value={rules.doubleRule}
              onChange={(value) => settings.setRules({ doubleRule: value })}
              options={[
                { value: 'any', label: '2+' },
                { value: '9-11', label: '9-11' },
                { value: '10-11', label: '10-11' },
                { value: 'none', label: '—' },
              ]}
            />
          </div>
        </Row>
        <Row label={t('rules.das')}>
          <Toggle checked={rules.doubleAfterSplit} onChange={(value) => settings.setRules({ doubleAfterSplit: value })} />
        </Row>
        <Row label={t('rules.surrender')}>
          <div className="w-[190px]">
            <Segmented
              size="sm"
              value={rules.surrender}
              onChange={(value) => settings.setRules({ surrender: value })}
              options={[
                { value: 'none', label: t('common.none') },
                { value: 'late', label: t('rules.surrender.late') },
                { value: 'early', label: t('rules.surrender.early') },
              ]}
            />
          </div>
        </Row>
        <Row label={t('rules.maxSplits')} hint={pluralise(t, settings.language, 'hands', rules.maxSplits + 1)}>
          <Stepper value={rules.maxSplits} min={0} max={3} onChange={(value) => settings.setRules({ maxSplits: value })} />
        </Row>
        <Row label={t('rules.resplitAces')}>
          <Toggle checked={rules.resplitAces} onChange={(value) => settings.setRules({ resplitAces: value })} />
        </Row>
        <Row label={t('rules.hitSplitAces')}>
          <Toggle checked={rules.hitSplitAces} onChange={(value) => settings.setRules({ hitSplitAces: value })} />
        </Row>
        <Row label={t('rules.insurance')}>
          <Toggle checked={rules.insuranceAllowed} onChange={(value) => settings.setRules({ insuranceAllowed: value })} />
        </Row>
        <Row label={t('rules.holeCard')} hint={rules.peek ? t('rules.holeCard.american') : t('rules.holeCard.european')}>
          <div className="w-[150px]">
            <Segmented
              size="sm"
              value={rules.peek ? 'us' : 'eu'}
              onChange={(value) => settings.setRules({ peek: value === 'us' })}
              options={[
                { value: 'us', label: 'US' },
                { value: 'eu', label: 'EU' },
              ]}
            />
          </div>
        </Row>
        <Divider />
        <Row label={t('rules.players')}>
          <Stepper value={settings.otherPlayers} min={0} max={6} onChange={(value) => settings.set('otherPlayers', value)} />
        </Row>
        <Row label={t('rules.penetration')} hint={`${Math.round(settings.penetration * 100)}%`}>
          <Stepper
            value={settings.penetration}
            min={0.4}
            max={0.95}
            step={0.05}
            format={(value) => `${Math.round(value * 100)}%`}
            onChange={(value) => settings.set('penetration', value)}
          />
        </Row>
      </Card>

      <Card title={t('settings.appearance')}>
        <Row label={t('settings.theme')}>
          <div className="w-[210px]">
            <Segmented
              size="sm"
              value={settings.theme}
              onChange={(value) => settings.set('theme', value)}
              options={[
                { value: 'dark', label: t('settings.theme.dark') },
                { value: 'felt', label: t('settings.theme.felt') },
                { value: 'midnight', label: t('settings.theme.midnight') },
                { value: 'black', label: t('settings.theme.black') },
              ]}
            />
          </div>
        </Row>

        <Divider />

        {/* Colour alone never carries meaning here: each swatch is labelled underneath. */}
        <div style={{ paddingTop: 'var(--row-pad)', paddingBottom: 'var(--row-pad)' }}>
          <div className="mb-2.5 text-[15px]">{t('settings.accent')}</div>
          <div className="flex gap-2">
            {ACCENTS.map((accent) => {
              const active = settings.accent === accent.id;
              return (
                <button
                  key={accent.id}
                  onClick={() => {
                    hapticSelection();
                    settings.set('accent', accent.id);
                  }}
                  aria-pressed={active}
                  className="press flex flex-1 flex-col items-center gap-1.5 rounded-2xl border py-2.5"
                  style={{
                    background: active ? 'var(--surface-3)' : 'var(--surface-2)',
                    borderColor: active ? accent.swatch : 'var(--hairline)',
                  }}
                >
                  <span
                    className="h-6 w-6 rounded-full"
                    style={{
                      background: `linear-gradient(180deg, ${accent.swatch}, color-mix(in srgb, ${accent.swatch} 68%, #000))`,
                      boxShadow: active ? `0 0 0 3px ${accent.swatch}44` : 'inset 0 1px 0 rgba(255,255,255,0.3)',
                    }}
                  />
                  <span className="text-[10px] font-semibold text-ink-muted">{t(accent.key)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Divider />

        <Row label={t('settings.density')}>
          <div className="w-[210px]">
            <Segmented
              size="sm"
              value={settings.density}
              onChange={(value) => settings.set('density', value)}
              options={[
                { value: 'compact', label: t('settings.density.compact') },
                { value: 'normal', label: t('settings.density.normal') },
                { value: 'spacious', label: t('settings.density.spacious') },
              ]}
            />
          </div>
        </Row>

        <div style={{ paddingTop: 'var(--row-pad)', paddingBottom: 'var(--row-pad)' }}>
          <div className="mb-2 text-[15px]">{t('settings.fontScale')}</div>
          <Slider
            value={settings.fontScale}
            onChange={(value) => settings.set('fontScale', value)}
            min={0.9}
            max={1.25}
            step={0.05}
            format={(value) => `${Math.round(value * 100)}%`}
          />
        </div>

        <Divider />

        <Row label={t('settings.animations')}>
          <Toggle checked={settings.animations} onChange={(value) => settings.set('animations', value)} />
        </Row>
        <Row label={t('settings.showActionCodes')} hint={t('settings.showActionCodesHint')}>
          <Toggle checked={settings.showActionCodes} onChange={(value) => settings.set('showActionCodes', value)} />
        </Row>
      </Card>

      <Card title={t('settings.panels')} subtitle={t('settings.panelsHint')}>
        {PANELS.map((panel) => (
          <Row key={panel.id} label={t(panel.key)}>
            <Toggle checked={settings.panels[panel.id]} onChange={(value) => settings.setPanel(panel.id, value)} />
          </Row>
        ))}
        <Row label={t('settings.showCounting')}>
          <Toggle checked={settings.showCounting} onChange={(value) => settings.set('showCounting', value)} />
        </Row>
      </Card>

      <Card title={t('settings.interface')}>
        <Row label={t('settings.mode')} hint={t('settings.modeHint')}>
          <div className="w-[170px]">
            <Segmented
              size="sm"
              value={settings.advanced ? 'advanced' : 'simple'}
              onChange={(value) => settings.set('advanced', value === 'advanced')}
              options={[
                { value: 'simple', label: t('settings.mode.simple') },
                { value: 'advanced', label: t('settings.mode.advanced') },
              ]}
            />
          </div>
        </Row>
        <Row label={t('settings.language')}>
          <div className="w-[150px]">
            <Segmented
              size="sm"
              value={settings.language}
              onChange={(value) => settings.set('language', value)}
              options={[
                { value: 'ru', label: 'Русский' },
                { value: 'en', label: 'English' },
              ]}
            />
          </div>
        </Row>
        <Row label={t('settings.numberFormat')}>
          <div className="w-[170px]">
            <Segmented
              size="sm"
              value={settings.numberFormat}
              onChange={(value) => settings.set('numberFormat', value)}
              options={[
                { value: 'percent', label: '34.7%' },
                { value: 'decimal', label: '0.347' },
              ]}
            />
          </div>
        </Row>
        <Row label={t('settings.haptics')}>
          <Toggle
            checked={settings.haptics}
            onChange={(value) => {
              settings.set('haptics', value);
              setHapticsEnabled(value);
            }}
          />
        </Row>
      </Card>

      <Card
        title={t('settings.statistics')}
        subtitle={
          !apiConfigured
            ? undefined
            : sync === 'offline'
              ? t('settings.syncOffline')
              : sync === 'online'
                ? t('settings.syncOk')
                : undefined
        }
      >
        <Row label={t('settings.saveHistory')}>
          <Toggle checked={settings.saveHistory} onChange={(value) => settings.set('saveHistory', value)} />
        </Row>
        {apiConfigured && (
          <Row label={t('settings.sync')} hint={t('settings.syncHint')}>
            <Toggle checked={settings.syncEnabled} onChange={(value) => settings.set('syncEnabled', value)} />
          </Row>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            onClick={() =>
              download(
                `blackjack-export-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ exportedAt: new Date().toISOString(), settings: { ...settings }, hands }, null, 2),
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
          {t('settings.clearHistory')} ({hands.length})
        </Button>
      </Card>

      <Card title={t('settings.about')}>
        <p className="text-[14px] leading-relaxed text-ink-secondary">{t('settings.aboutText')}</p>
        <p className="hint mt-3">{t('settings.engineNote')}</p>
        <p className="hint mt-3 tabular">
          {t('settings.version')} {APP_VERSION}
        </p>
        <Button
          className="mt-3"
          variant="ghost"
          size="lg"
          onClick={() => {
            void confirmDialog(t('common.reset') + '?').then((confirmed) => {
              if (confirmed) settings.resetAll();
            });
          }}
        >
          {t('common.reset')}
        </Button>
      </Card>
    </div>
  );
}
