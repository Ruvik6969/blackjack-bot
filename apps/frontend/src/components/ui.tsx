import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { haptic, hapticSelection } from '@/telegram/sdk';

export function Card({
  children,
  className = '',
  title,
  subtitle,
  right,
}: {
  children?: ReactNode;
  className?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="section-title">{title}</h2>}
            {subtitle && <p className="hint mt-1">{subtitle}</p>}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Button({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  disabled = false,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const base =
    'tap inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100';
  const sizes = {
    sm: 'px-3 py-2 text-[13px] min-h-[40px]',
    md: 'px-4 py-2.5 text-[15px]',
    lg: 'px-5 py-3.5 text-[16px] w-full',
  };
  const variants = {
    default: 'bg-surface-3 text-ink border border-hairline',
    primary: 'text-white',
    ghost: 'text-ink-secondary border border-hairline',
    danger: 'text-white',
  };
  const style =
    variant === 'primary'
      ? { background: 'var(--tg-accent)' }
      : variant === 'danger'
        ? { background: 'var(--status-critical)' }
        : undefined;
  return (
    <button
      type={type}
      disabled={disabled}
      style={style}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      onClick={() => {
        if (disabled) return;
        haptic('light');
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  hint?: string;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`flex gap-1 rounded-2xl border border-hairline p-1 ${className}`}
      style={{ background: 'var(--surface-2)' }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            role="tab"
            aria-selected={active}
            onClick={() => {
              hapticSelection();
              onChange(option.value);
            }}
            className={`tap flex-1 rounded-xl px-2 text-center font-semibold transition ${
              size === 'sm' ? 'py-1.5 text-[12px] min-h-[36px]' : 'py-2 text-[13px]'
            } ${active ? 'text-white' : 'text-ink-muted'}`}
            style={active ? { background: 'var(--surface-3)', boxShadow: '0 1px 0 rgba(255,255,255,0.06) inset' } : undefined}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Row({
  label,
  hint,
  children,
  className = '',
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-3 py-2.5 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-tight">{label}</div>
        {hint && <div className="hint mt-0.5">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => {
        hapticSelection();
        onChange(!checked);
      }}
      className="tap relative h-[31px] w-[51px] rounded-full transition"
      style={{ background: checked ? 'var(--tg-accent)' : 'var(--surface-3)' }}
    >
      <span
        className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white transition-all"
        style={{ left: checked ? '22px' : '2px' }}
      />
    </button>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  format,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
}) {
  const change = (delta: number): void => {
    const next = Math.min(max, Math.max(min, Number((value + delta).toFixed(6))));
    if (next !== value) {
      haptic('light');
      onChange(next);
    }
  };
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-hairline p-1" style={{ background: 'var(--surface-2)' }}>
      <button className="tap h-9 w-9 rounded-xl text-lg font-bold text-ink-secondary" onClick={() => change(-step)}>
        −
      </button>
      <span className="tabular min-w-[3.5rem] text-center text-[15px] font-semibold">
        {format ? format(value) : value}
      </span>
      <button className="tap h-9 w-9 rounded-xl text-lg font-bold text-ink-secondary" onClick={() => change(step)}>
        +
      </button>
    </div>
  );
}

export function NumberField({
  value,
  onChange,
  min = 0,
  max = 1e9,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-hairline px-3 py-1.5" style={{ background: 'var(--surface-2)' }}>
      <input
        type="number"
        inputMode="decimal"
        value={String(value)}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        }}
        className="tabular w-24 bg-transparent text-right text-[15px] font-semibold outline-none"
      />
      {suffix && <span className="text-[13px] text-ink-muted">{suffix}</span>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = 'default',
  className = '',
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'good' | 'bad' | 'accent';
  className?: string;
}) {
  const colour =
    tone === 'good'
      ? 'var(--status-good)'
      : tone === 'bad'
        ? 'var(--status-critical)'
        : tone === 'accent'
          ? 'var(--series-1)'
          : 'var(--text-primary)';
  return (
    <div className={`rounded-2xl border border-hairline p-3 ${className}`} style={{ background: 'var(--surface-2)' }}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">{label}</div>
      <div className="tabular mt-1 text-[20px] font-bold leading-none" style={{ color: colour }}>
        {value}
      </div>
      {sub && <div className="mt-1 text-[12px] text-ink-muted">{sub}</div>}
    </div>
  );
}

/** Labelled proportion bar. The number is always written out, never colour-only. */
export function Meter({
  label,
  value,
  display,
  colour = 'var(--series-1)',
}: {
  label: ReactNode;
  value: number;
  display: string;
  colour?: string;
}) {
  const width = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-ink-secondary">{label}</span>
        <span className="tabular text-[14px] font-semibold">{display}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}>
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${width}%`, background: colour }} />
      </div>
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <button aria-label="close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className="animate-fade-up relative max-h-[86vh] w-full overflow-y-auto rounded-t-[22px] border-t border-hairline p-4 pb-[calc(1rem+var(--tg-safe-bottom))]"
        style={{ background: 'var(--surface-1)' }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: 'var(--surface-3)' }} />
        {title && <h2 className="mb-3 text-[17px] font-bold">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Chip({
  children,
  active = false,
  onClick,
  tone,
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  tone?: string;
}) {
  return (
    <button
      onClick={() => {
        if (!onClick) return;
        hapticSelection();
        onClick();
      }}
      className={`tap rounded-full border px-3 py-1.5 text-[13px] font-semibold transition ${
        active ? 'text-white' : 'text-ink-secondary'
      }`}
      style={{
        background: active ? (tone ?? 'var(--tg-accent)') : 'var(--surface-2)',
        borderColor: active ? 'transparent' : 'var(--hairline)',
      }}
    >
      {children}
    </button>
  );
}

export function Divider() {
  return <div className="my-2 h-px w-full" style={{ background: 'var(--hairline)' }} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-[14px] text-ink-muted">{children}</p>;
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}>
      <div
        className="h-full rounded-full transition-[width] duration-150"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: 'var(--tg-accent)' }}
      />
    </div>
  );
}
