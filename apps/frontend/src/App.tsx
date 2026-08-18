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

type Tab = 'table' | 'deck' | 'stats' | 'tools' | 'settings';

const TABS: { id: Tab; icon: string; key: 'nav.table' | 'nav.deck' | 'nav.stats' | 'nav.tools' | 'nav.settings' }[] = [
  { id: 'table', icon: '♠', key: 'nav.table' },
  { id: 'deck', icon: '🃏', key: 'nav.deck' },
  { id: 'stats', icon: '📊', key: 'nav.stats' },
  { id: 'tools', icon: '🧰', key: 'nav.tools' },
  { id: 'settings', icon: '⚙', key: 'nav.settings' },
];

const TOOL_TITLES: Record<ToolRoute, 'tools.simulator' | 'tools.strategy' | 'tools.calculator' | 'tools.bankroll' | 'tools.history'> = {
  simulator: 'tools.simulator',
  strategy: 'tools.strategy',
  calculator: 'tools.calculator',
  bankroll: 'tools.bankroll',
  history: 'tools.history',
};

export function App() {
  const t = useT();
  const [tab, setTab] = useState<Tab>('table');
  const [tool, setTool] = useState<ToolRoute | null>(null);

  const haptics = useSettings((state) => state.haptics);
  const animations = useSettings((state) => state.animations);
  const language = useSettings((state) => state.language);
  const syncEnabled = useSettings((state) => state.syncEnabled);

  useEffect(() => setHapticsEnabled(haptics), [haptics]);

  useEffect(() => {
    document.documentElement.dataset.animations = animations ? 'on' : 'off';
    document.documentElement.lang = language;
  }, [animations, language]);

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

  return (
    <div className="mx-auto min-h-full w-full max-w-[520px]">
      <header
        className="sticky top-0 z-20 flex items-center gap-3 px-4 pb-2 pt-[calc(0.75rem+var(--tg-safe-top))]"
        style={{ background: 'var(--surface-0)' }}
      >
        {tool && (
          <button className="tap -ml-1 pr-1 text-[18px] text-ink-secondary" onClick={goBack} aria-label={t('common.back')}>
            ‹
          </button>
        )}
        <h1 className="text-[20px] font-bold tracking-tight">{title}</h1>
      </header>

      <main className="px-3">
        <ErrorBoundary title={t('error.title')} body={t('error.body')} reload={t('error.reload')} key={`${tab}-${tool}`}>
          {screen}
        </ErrorBoundary>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[520px] justify-around border-t px-2 pb-[var(--tg-safe-bottom)] pt-1"
        style={{ background: 'var(--surface-1)', borderColor: 'var(--hairline)' }}
      >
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
              className="tap flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5"
              style={{ color: active ? 'var(--tg-accent)' : 'var(--text-muted)' }}
            >
              <span className="text-[18px] leading-none">{item.icon}</span>
              <span className="text-[10px] font-semibold">{t(item.key)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

let pushTimer = 0;
