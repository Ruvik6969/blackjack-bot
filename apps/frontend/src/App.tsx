import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useT } from '@/hooks/useApp';
import { BankrollScreen } from '@/screens/BankrollScreen';
import { CalculatorScreen } from '@/screens/CalculatorScreen';
import { DeckScreen } from '@/screens/DeckScreen';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { SimulatorScreen } from '@/screens/SimulatorScreen';
import { StatsScreen } from '@/screens/StatsScreen';
import { StrategyScreen } from '@/screens/StrategyScreen';
import { TableScreen } from '@/screens/TableScreen';
import { ToolsScreen, type ToolRoute } from '@/screens/ToolsScreen';
import { serialisableSettings, useSettings } from '@/store/settings';
import { useSession } from '@/store/session';
import { api, apiConfigured } from '@/api/client';
import { hapticSelection, setHapticsEnabled } from '@/telegram/sdk';
import { useBackButton } from '@/telegram/useTelegram';
import type { TranslationKey } from '@/lib/i18n';

type Tab = 'table' | 'deck' | 'stats' | 'tools' | 'settings';

/**
 * Nav icons are inline paths rather than emoji: emoji render differently on every
 * platform and at a different optical weight from each other, which is exactly what
 * makes a tab bar look unfinished.
 */
const ICONS: Record<Tab, string> = {
  table: 'M12 3 4.5 12 12 21l7.5-9L12 3Z',
  deck: 'M7 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm12 3.2a2 2 0 0 1 1 1.73v9.14a2.9 2.9 0 0 1-2.9 2.9H9',
  stats: 'M5 20V10m7 10V4m7 16v-7',
  tools: 'M4 7h10M4 12h16M4 17h7m6-10 3 3-3 3m0 4 3 3-3 3',
  settings:
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8.4-2.6a8.5 8.5 0 0 0 0-1.8l2-1.5-2-3.4-2.3 1a8.6 8.6 0 0 0-1.6-.9L16.1 3h-4l-.4 2.3c-.6.2-1.1.5-1.6.9l-2.3-1-2 3.4 2 1.5a8.5 8.5 0 0 0 0 1.8l-2 1.5 2 3.4 2.3-1c.5.4 1 .7 1.6.9l.4 2.3h4l.4-2.3c.6-.2 1.1-.5 1.6-.9l2.3 1 2-3.4-2-1.5Z',
};

const TABS: { id: Tab; key: TranslationKey }[] = [
  { id: 'table', key: 'nav.table' },
  { id: 'deck', key: 'nav.deck' },
  { id: 'stats', key: 'nav.stats' },
  { id: 'tools', key: 'nav.tools' },
  { id: 'settings', key: 'nav.settings' },
];

const TOOL_TITLES: Record<ToolRoute, TranslationKey> = {
  simulator: 'tools.simulator',
  strategy: 'tools.strategy',
  calculator: 'tools.calculator',
  bankroll: 'tools.bankroll',
  history: 'tools.history',
};

function TabIcon({ tab, active }: { tab: Tab; active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="transition-[stroke-width] duration-200"
    >
      <path d={ICONS[tab]} />
    </svg>
  );
}

export function App() {
  const t = useT();
  const [tab, setTab] = useState<Tab>('table');
  const [tool, setTool] = useState<ToolRoute | null>(null);

  const haptics = useSettings((state) => state.haptics);
  const animations = useSettings((state) => state.animations);
  const language = useSettings((state) => state.language);
  const syncEnabled = useSettings((state) => state.syncEnabled);
  const theme = useSettings((state) => state.theme);
  const accent = useSettings((state) => state.accent);
  const density = useSettings((state) => state.density);
  const fontScale = useSettings((state) => state.fontScale);

  useEffect(() => setHapticsEnabled(haptics), [haptics]);

  // Appearance is applied to <html> so plain CSS can do the theming, with no
  // React state threaded through every component that happens to draw a colour.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.animations = animations ? 'on' : 'off';
    root.dataset.theme = theme;
    root.dataset.accent = accent;
    root.dataset.density = density;
    root.style.setProperty('--font-scale', String(fontScale));
    root.lang = language;
  }, [animations, language, theme, accent, density, fontScale]);

  // History lives on the device first. The server copy is a backup that is only
  // pulled when there is nothing local, so an offline session can never be wiped.
  useEffect(() => {
    if (!apiConfigured || !syncEnabled) return;
    const state = useSession.getState();
    if (state.hands.length === 0) void state.pullFromServer();
    else void api.health().then(() => state.setSync('online')).catch(() => state.setSync('offline'));
  }, [syncEnabled]);

  // Settings are pushed up, debounced, so they survive a reinstall.
  useEffect(() => {
    if (!apiConfigured || !syncEnabled) return;
    const unsubscribe = useSettings.subscribe((state) => {
      window.clearTimeout(pushTimer);
      pushTimer = window.setTimeout(() => {
        void api.putSettings(serialisableSettings(state)).catch(() => undefined);
      }, 1200);
    });
    return () => {
      window.clearTimeout(pushTimer);
      unsubscribe();
    };
  }, [syncEnabled]);

  const goBack = useCallback(() => {
    if (tool) {
      setTool(null);
      return;
    }
    if (tab !== 'table') setTab('table');
  }, [tool, tab]);

  useBackButton(tool !== null || tab !== 'table' ? goBack : null);

  const title = useMemo(() => {
    if (tool) return t(TOOL_TITLES[tool]);
    const found = TABS.find((item) => item.id === tab);
    return found ? t(found.key) : '';
  }, [tab, tool, t]);

  const screen = tool ? (
    tool === 'simulator' ? (
      <SimulatorScreen />
    ) : tool === 'strategy' ? (
      <StrategyScreen />
    ) : tool === 'calculator' ? (
      <CalculatorScreen />
    ) : tool === 'bankroll' ? (
      <BankrollScreen />
    ) : (
      <HistoryScreen />
    )
  ) : tab === 'table' ? (
    <TableScreen onOpenSettings={() => setTab('settings')} />
  ) : tab === 'deck' ? (
    <DeckScreen />
  ) : tab === 'stats' ? (
    <StatsScreen
      onOpenHistory={() => {
        setTab('tools');
        setTool('history');
      }}
    />
  ) : tab === 'tools' ? (
    <ToolsScreen onOpen={setTool} />
  ) : (
    <SettingsScreen />
  );

  const activeIndex = TABS.findIndex((item) => item.id === tab);

  return (
    <div className="mx-auto min-h-full w-full max-w-[520px]">
      {/*
        The header blurs whatever scrolls under it instead of hiding it behind an
        opaque bar — content stays visible as it passes, which is what makes the
        scroll feel continuous rather than clipped.
      */}
      <header
        className="sticky top-0 z-20 flex items-center gap-2 px-4 pb-3 pt-[calc(0.875rem+var(--tg-safe-top))]"
        style={{
          background: 'color-mix(in srgb, var(--surface-0) 82%, transparent)',
          backdropFilter: 'blur(16px) saturate(1.4)',
          WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
        }}
      >
        {tool && (
          <button
            className="tap press -ml-2 flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}
            onClick={goBack}
            aria-label={t('common.back')}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        <h1 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h1>
      </header>

      <main className="px-3" style={{ paddingBottom: 'calc(84px + var(--tg-safe-bottom))' }}>
        <ErrorBoundary title={t('error.title')} body={t('error.body')} reload={t('error.reload')} key={`${tab}-${tool}`}>
          <div key={`${tab}-${tool}`} className="animate-fade-up">
            {screen}
          </div>
        </ErrorBoundary>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[520px] border-t px-2 pb-[var(--tg-safe-bottom)] pt-1.5"
        style={{
          background: 'color-mix(in srgb, var(--surface-1) 88%, transparent)',
          backdropFilter: 'blur(20px) saturate(1.5)',
          WebkitBackdropFilter: 'blur(20px) saturate(1.5)',
          borderColor: 'var(--hairline)',
          boxShadow: '0 -8px 28px -12px rgba(0,0,0,0.7)',
        }}
      >
        {/* A single indicator that slides between tabs, rather than five that fade. */}
        <div className="relative">
          {activeIndex >= 0 && !tool && (
            <span
              aria-hidden="true"
              className="absolute top-0 h-[3px] rounded-full transition-transform duration-300"
              style={{
                width: `${100 / TABS.length}%`,
                left: 0,
                transform: `translateX(${activeIndex * 100}%)`,
                transitionTimingFunction: 'var(--spring)',
                background: 'var(--accent)',
                boxShadow: '0 0 12px var(--accent-glow)',
              }}
            />
          )}
          <div className="flex justify-around">
            {TABS.map((item) => {
              const active = tab === item.id && !tool;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    hapticSelection();
                    setTool(null);
                    setTab(item.id);
                  }}
                  className="tap press flex flex-1 flex-col items-center gap-1 rounded-xl pb-1 pt-2.5"
                  style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                  aria-current={active ? 'page' : undefined}
                >
                  <TabIcon tab={item.id} active={active} />
                  <span className="text-[10px] font-semibold tracking-tight">{t(item.key)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}

let pushTimer = 0;
