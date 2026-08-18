import { RANKS, rankLabel, type Rank } from '@bja/engine';
import { haptic } from '@/telegram/sdk';

const SIZES = {
  xs: { w: 26, h: 36, font: 13, radius: 5 },
  sm: { w: 34, h: 47, font: 16, radius: 6 },
  md: { w: 42, h: 58, font: 20, radius: 8 },
  lg: { w: 52, h: 72, font: 25, radius: 9 },
};

export type CardSize = keyof typeof SIZES;

/**
 * A playing card face. Suits are deliberately absent: blackjack maths only depends
 * on rank, so asking for a suit would be extra taps for no extra information.
 */
export function PlayingCard({
  rank,
  size = 'md',
  dimmed = false,
  onClick,
}: {
  rank: Rank;
  size?: CardSize;
  dimmed?: boolean;
  onClick?: () => void;
}) {
  const spec = SIZES[size];
  // A card is rendered as a plain element unless it is actually clickable: hands are
  // themselves buttons, and a button inside a button is invalid HTML that breaks taps.
  const Element = onClick ? 'button' : 'span';
  return (
    <Element
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      role={onClick ? undefined : 'img'}
      className={`animate-pop-in relative inline-block shrink-0 select-none font-bold leading-none transition ${
        onClick ? 'active:scale-95' : ''
      }`}
      style={{
        width: spec.w,
        height: spec.h,
        borderRadius: spec.radius,
        background: dimmed ? '#8f9aa6' : '#f7f8fa',
        color: '#0b0f14',
        boxShadow: '0 2px 6px rgba(0,0,0,0.4), inset 0 0 0 1px rgba(0,0,0,0.12)',
      }}
      aria-label={rankLabel(rank)}
    >
      <span
        className="absolute left-[3px] top-[2px] font-extrabold"
        style={{ fontSize: Math.round(spec.font * 0.45) }}
      >
        {rankLabel(rank)}
      </span>
      <span className="absolute inset-0 flex items-center justify-center" style={{ fontSize: spec.font }}>
        {rankLabel(rank)}
      </span>
    </Element>
  );
}

/** Dashed outline standing in for a card that has not been entered yet. */
export function CardSlot({ size = 'md', label }: { size?: CardSize; label?: string }) {
  const spec = SIZES[size];
  return (
    <div
      className="flex shrink-0 items-center justify-center border border-dashed text-[11px] font-semibold text-ink-muted"
      style={{
        width: spec.w,
        height: spec.h,
        borderRadius: spec.radius,
        borderColor: 'var(--hairline)',
        background: 'var(--surface-2)',
      }}
    >
      {label ?? '?'}
    </div>
  );
}

/**
 * The rank keypad. Thirteen large targets in two rows: the whole point is that a
 * round can be entered in a couple of seconds without any precision tapping.
 */
export function CardKeypad({
  onPick,
  disabledRanks = [],
  counts,
}: {
  onPick: (rank: Rank) => void;
  disabledRanks?: Rank[];
  /** Remaining count per rank, shown under each key so exhausted ranks are obvious. */
  counts?: Record<Rank, number>;
}) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {RANKS.map((rank) => {
        const remaining = counts?.[rank];
        const disabled = disabledRanks.includes(rank) || remaining === 0;
        return (
          <button
            key={rank}
            type="button"
            disabled={disabled}
            onClick={() => {
              haptic('medium');
              onPick(rank);
            }}
            className="tap flex flex-col items-center justify-center rounded-xl border font-bold transition active:scale-95 disabled:opacity-30"
            style={{
              background: disabled ? 'var(--surface-2)' : '#f7f8fa',
              color: disabled ? 'var(--text-muted)' : '#0b0f14',
              borderColor: 'var(--hairline)',
              minHeight: 46,
            }}
          >
            <span className="text-[17px] leading-none">{rankLabel(rank)}</span>
            {remaining !== undefined && (
              <span
                className="tabular mt-0.5 text-[9px] font-semibold leading-none"
                style={{ color: disabled ? 'var(--text-muted)' : '#5b6470' }}
              >
                {remaining}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
