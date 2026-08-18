import type { ReactNode } from 'react';
import { useT } from '@/hooks/useApp';
import { hapticSelection } from '@/telegram/sdk';

export type ToolRoute = 'simulator' | 'strategy' | 'calculator' | 'bankroll' | 'history';

function ToolRow({
  icon,
  title,
  hint,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={() => {
        hapticSelection();
        onClick();
      }}
      className="card-tight flex w-full items-center gap-3 text-left transition active:scale-[0.99]"
    >
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[20px]"
        style={{ background: 'var(--surface-3)' }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className="block text-[13px] text-ink-muted">{hint}</span>
      </span>
      <span className="text-ink-muted">›</span>
    </button>
  );
}

export function ToolsScreen({ onOpen }: { onOpen: (route: ToolRoute) => void }) {
  const t = useT();
  return (
    <div className="space-y-2 pb-6">
      <ToolRow icon="🎲" title={t('tools.simulator')} hint={t('tools.simulatorHint')} onClick={() => onOpen('simulator')} />
      <ToolRow icon="📋" title={t('tools.strategy')} hint={t('tools.strategyHint')} onClick={() => onOpen('strategy')} />
      <ToolRow icon="🧮" title={t('tools.calculator')} hint={t('tools.calculatorHint')} onClick={() => onOpen('calculator')} />
      <ToolRow icon="💰" title={t('tools.bankroll')} hint={t('tools.bankrollHint')} onClick={() => onOpen('bankroll')} />
      <ToolRow icon="🗂" title={t('tools.history')} hint={t('tools.historyHint')} onClick={() => onOpen('history')} />
    </div>
  );
}
