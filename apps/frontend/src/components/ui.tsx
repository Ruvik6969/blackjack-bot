import type { ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';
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
    'tap press relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-2xl font-semibold disabled:opacity-40 disabled:active:scale-100 disabled:active:filter-none';
  const sizes = {
    sm: 'px-3.5 py-2 text-[13px] min-h-[40px]',
    md: 'px-4 py-2.5 text-[15px]',
    lg: 'px-5 py-3.5 text-[16px] w-full',
  };

  /*
   * Filled buttons are a vertical gradient with a bright inner top edge. A flat fill
   * plus a drop shadow reads as a rectangle sitting on the page; the inner highlight
   * is what makes it read as a raised, pressable object.
   */
  const styles: Record<string, React.CSSProperties> = {
    default: {
      background: 'linear-gradient(180deg, var(--surface-4), var(--surface-3))',
      color: 'var(--text-primary)',
      border: '1px solid var(--hairline-strong)',
      boxShadow: 'var(--elev-1), inset 0 1px 0 rgba(255,255,255,0.08)',
    },
    primary: {
      background: 'linear-gradient(180deg, var(--accent-soft), var(--accent))',
      color: 'var(--accent-contrast)',
      border: '1px solid transparent',
      boxShadow: '0 6px 20px -8px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.24)',
    },
    ghost: {
      background: 'transparent',
      color: 'var(--text-secondary)',
      border: '1px solid var(--hairline-strong)',
    },
    danger: {
      background: 'linear-gradient(180deg, #ef6a6a, var(--status-critical))',
      color: '#fff',
      border: '1px solid transparent',
      boxShadow: '0 6px 20px -8px rgba(224,79,79,0.45), inset 0 1px 0 rgba(255,255,255,0.22)',
    },
  };

  return (
    <button
      type={type}
      disabled={disabled}
      style={styles[variant]}
      className={`${base} ${sizes[size]} ${className}`}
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

/**
 * Segmented control with a single thumb that slides between options. The thumb is one
 * absolutely positioned element rather than a background on the active button, because
 * a moving object tells you which way the selection went; a cross-fade does not.
 */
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
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  return (
    <div
      role="tablist"
      className={`relative flex gap-1 rounded-2xl border p-1 ${className}`}
      style={{
        background: 'var(--surface-2)',
        borderColor: 'var(--hairline)',
        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.35)',
      }}
    >
      <span
        aria-hidden="true"
        className="absolute bottom-1 top-1 rounded-xl transition-transform duration-300"
        style={{
          width: `calc((100% - 0.5rem - ${(options.length - 1) * 0.25}rem) / ${options.length})`,
          left: '0.25rem',
          transform: `translateX(calc(${index} * (100% + 0.25rem)))`,
          transitionTimingFunction: 'var(--spring)',
          background: 'linear-gradient(180deg, var(--surface-4), var(--surface-3))',
          boxShadow: 'var(--elev-1), inset 0 1px 0 rgba(255,255,255,0.1)',
        }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            role="tab"
            aria-selected={active}
            title={option.hint}
            onClick={() => {
              hapticSelection();
              onChange(option.value);
            }}
            className={`relative z-10 flex-1 select-none rounded-xl px-2 text-center font-semibold transition-colors duration-200 ${
              size === 'sm' ? 'min-h-[34px] py-1.5 text-[12px]' : 'min-h-[40px] py-2 text-[13px]'
            }`}
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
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
    <div
      className={`flex items-center justify-between gap-3 ${className}`}
      style={{ paddingTop: 'var(--row-pad)', paddingBottom: 'var(--row-pad)' }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-tight">{label}</div>
        {hint && <div className="hint mt-1">{hint}</div>}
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
      className="tap relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300"
      style={{
        background: checked ? 'linear-gradient(180deg, var(--accent-soft), var(--accent))' : 'var(--surface-3)',
        boxShadow: checked
          ? '0 2px 10px -2px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.2)'
          : 'inset 0 1px 3px rgba(0,0,0,0.45)',
      }}
    >
      {/* The knob stretches slightly while travelling, which reads as weight. */}
      <span
        className="absolute top-[2px] h-[27px] rounded-full bg-white transition-all duration-300"
        style={{
          left: checked ? 'calc(100% - 29px)' : '2px',
          width: '27px',
          transitionTimingFunction: 'var(--spring)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
        }}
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
  const atMin = value <= min;
  const atMax = value >= max;
  return (
    <div
      className="flex items-center gap-1 rounded-2xl border p-1"
      style={{ background: 'var(--surface-2)', borderColor: 'var(--hairline)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.35)' }}
    >
      <button
        className="press flex h-9 w-9 items-center justify-center rounded-xl text-[20px] font-bold leading-none disabled:opacity-30"
        style={{ background: 'var(--surface-3)', color: 'var(--text-secondary)' }}
        onClick={() => change(-step)}
        disabled={atMin}
        aria-label="−"
      >
        −
      </button>
      <span className="tabular min-w-[3.5rem] text-center text-[15px] font-bold">{format ? format(value) : value}</span>
      <button
        className="press flex h-9 w-9 items-center justify-center rounded-xl text-[20px] font-bold leading-none disabled:opacity-30"
        style={{ background: 'var(--surface-3)', color: 'var(--text-secondary)' }}
        onClick={() => change(step)}
        disabled={atMax}
        aria-label="+"
      >
        +
      </button>
    </div>
  );
}

/**
 * A slider for values where the exact number matters less than the feel of the
 * range — text size, Kelly fraction, penetration.
 */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}) {
  const id = useId();
  const fraction = max === min ? 0 : (value - min) / (max - min);
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-9 flex-1 cursor-pointer appearance-none bg-transparent"
        style={{
          // The filled portion is painted with a gradient stop at the thumb position,
          // so there is no second element to keep in sync with the value.
          background: `linear-gradient(90deg, var(--accent) 0%, var(--accent) ${fraction * 100}%, var(--surface-3) ${
            fraction * 100
          }%, var(--surface-3) 100%)`,
          backgroundSize: '100% 6px',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          borderRadius: 999,
        }}
      />
      {format && <span className="tabular w-14 text-right text-[14px] font-semibold">{format(value)}</span>}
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
    <div
      className="flex items-center gap-1 rounded-2xl border px-3 py-1.5"
      style={{ background: 'var(--surface-2)', borderColor: 'var(--hairline)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.35)' }}
    >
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
        className="tabular w-24 bg-transparent text-right text-[15px] font-bold outline-none"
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
          ? 'var(--accent)'
          : 'var(--text-primary)';
  return (
    <div
      className={`rounded-2xl border p-3 ${className}`}
      style={{
        background: 'linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0) 60%), var(--surface-2)',
        borderColor: 'var(--hairline)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
      }}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">{label}</div>
      <div className="figure mt-1.5 text-[22px] leading-none" style={{ color: colour }}>
        {value}
      </div>
      {sub && <div className="mt-1.5 text-[12px] text-ink-muted">{sub}</div>}
    </div>
  );
}

/** Labelled proportion bar. The number is always written out, never colour-only. */
export function Meter({
  label,
  value,
  display,
  colour = 'var(--accent)',
}: {
  label: ReactNode;
  value: number;
  display: string;
  colour?: string;
}) {
  const width = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="py-1.5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-ink-secondary">{label}</span>
        <span className="tabular text-[14px] font-bold">{display}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full"
        style={{ background: 'var(--surface-3)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.4)' }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${width}%`,
            background: `linear-gradient(90deg, color-mix(in srgb, ${colour} 72%, #000), ${colour})`,
            transitionTimingFunction: 'var(--spring)',
          }}
        />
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
  // Kept mounted for one animation frame after `open` goes false so the panel can
  // slide out; unmounting immediately makes every dismissal look like a glitch.
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 180);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <button
        aria-label="close"
        className="absolute inset-0 transition-opacity duration-200"
        style={{ background: 'rgba(0,0,0,0.62)', backdropFilter: 'blur(3px)', opacity: open ? 1 : 0 }}
        onClick={onClose}
      />
      <div
        className="relative max-h-[86vh] w-full max-w-[520px] overflow-y-auto rounded-t-[26px] border-t p-4 pb-[calc(1.25rem+var(--tg-safe-bottom))] transition-transform duration-200"
        style={{
          background: 'linear-gradient(180deg, var(--surface-2), var(--surface-1) 22%)',
          borderColor: 'var(--hairline-strong)',
          boxShadow: 'var(--elev-3)',
          transform: open ? 'translateY(0)' : 'translateY(100%)',
          transitionTimingFunction: 'var(--spring)',
        }}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full" style={{ background: 'var(--surface-4)' }} />
        {title && <h2 className="mb-3 text-[18px] font-bold tracking-[-0.01em]">{title}</h2>}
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
  const accent = tone ?? 'var(--accent)';
  return (
    <button
      onClick={() => {
        if (!onClick) return;
        hapticSelection();
        onClick();
      }}
      className="tap press shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold"
      style={
        active
          ? {
              background: `linear-gradient(180deg, color-mix(in srgb, ${accent} 82%, #fff), ${accent})`,
              borderColor: 'transparent',
              color: 'var(--accent-contrast)',
              boxShadow: `0 4px 14px -6px ${accent}, inset 0 1px 0 rgba(255,255,255,0.22)`,
            }
          : {
              background: 'var(--surface-2)',
              borderColor: 'var(--hairline)',
              color: 'var(--text-secondary)',
            }
      }
    >
      {children}
    </button>
  );
}

export function Divider() {
  return <div className="my-2 h-px w-full" style={{ background: 'var(--hairline)' }} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-[14px] text-ink-muted">{children}</p>;
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full"
      style={{ background: 'var(--surface-3)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.4)' }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-150"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: 'var(--accent)' }}
      />
    </div>
  );
}
