import { RANKS, rankLabel, type Rank } from '@bja/engine';
import { haptic } from '@/telegram/sdk';

const SIZES = {
  xs: { w: 28, h: 39, font: 14, radius: 6 },
  sm: { w: 36, h: 50, font: 17, radius: 7 },
  md: { w: 44, h: 61, font: 21, radius: 9 },
  lg: { w: 56, h: 78, font: 27, radius: 11 },
};

export type CardSize = keyof typeof SIZES;

/**
 * A playing card face. Suits are deliberately absent: blackjack maths only depends on
 * rank, so asking for a suit would be extra taps for no extra information.
 *
 * The face is a warm off-white gradient rather than flat #fff — a pure white rectangle
 * on a dark screen glares, and the gradient plus the inner hairline is what reads as
 * printed card stock instead of a white box.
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
  const label = rankLabel(rank);
  // A card is rendered as a plain element unless it is actually clickable: hands are
  // themselves buttons, and a button inside a button is invalid HTML that breaks taps.
  const Element = onClick ? 'button' : 'span';
  const corner = Math.round(spec.font * 0.42);

  return (
    <Element
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      role={onClick ? undefined : 'img'}
      className={`animate-deal relative inline-block shrink-0 select-none font-bold leading-none ${
        onClick ? 'press' : ''
      }`}
      style={{
        width: spec.w,
        height: spec.h,
        borderRadius: spec.radius,
        background: dimmed
          ? 'linear-gradient(160deg, #9aa5b1, #7d8894)'
          : 'linear-gradient(160deg, #ffffff 0%, #f2f4f7 52%, #e4e8ee 100%)',
        color: dimmed ? '#2b323a' : '#0b0f14',
        boxShadow:
          '0 3px 8px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(0,0,0,0.14), inset 0 1px 0 rgba(255,255,255,0.9)',
      }}
      aria-label={label}
    >
      <span className="absolute left-[4px] top-[3px] font-extrabold tracking-tight" style={{ fontSize: corner }}>
        {label}
      </span>
      <span
        className="absolute inset-0 flex items-center justify-center font-black tracking-[-0.03em]"
        style={{ fontSize: spec.font }}
      >
        {label}
      </span>
      {/* Mirrored corner index, the way a real card is printed. */}
      <span
        className="absolute bottom-[3px] right-[4px] font-extrabold tracking-tight"
        style={{ fontSize: corner, transform: 'rotate(180deg)' }}
      >
        {label}
      </span>
    </Element>
  );
}

/** Dashed outline standing in for a card that has not been entered yet. */
export function CardSlot({ size = 'md', label }: { size?: CardSize; label?: string }) {
  const spec = SIZES[size];
  return (
    <div
      className="flex shrink-0 items-center justify-center border border-dashed text-[12px] font-semibold text-ink-muted"
      style={{
        width: spec.w,
        height: spec.h,
        borderRadius: spec.radius,
        borderColor: 'var(--hairline-strong)',
        background: 'var(--surface-2)',
        boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.3)',
      }}
    >
      {label ?? '?'}
    </div>
  );
}

/**
 * The rank keypad. Thirteen large targets in two rows: the whole point is that a round
 * can be entered in a couple of seconds without any precision tapping.
 *
 * The remaining count sits under each rank, and a rank with nothing left is disabled
 * rather than merely dimmed — tapping it could only ever produce an invalid shoe.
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
        // Ranks running low get a warmer count colour, so a shoe going thin is visible
        // at a glance without reading any of the numbers.
        const low = remaining !== undefined && remaining > 0 && remaining <= 2;
        return (
          <button
            key={rank}
            type="button"
            disabled={disabled}
            onClick={() => {
              haptic('medium');
              onPick(rank);
            }}
            className="tap press flex flex-col items-center justify-center rounded-xl font-bold disabled:opacity-25"
            style={{
              background: disabled
                ? 'var(--surface-2)'
                : 'linear-gradient(160deg, #ffffff 0%, #f1f3f6 55%, #e3e7ed 100%)',
              color: disabled ? 'var(--text-muted)' : '#0b0f14',
              border: disabled ? '1px solid var(--hairline)' : '1px solid rgba(0,0,0,0.16)',
              boxShadow: disabled
                ? 'none'
                : '0 2px 6px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.9)',
              minHeight: 48,
            }}
          >
            <span className="text-[18px] font-black leading-none tracking-[-0.03em]">{rankLabel(rank)}</span>
            {remaining !== undefined && (
              <span
                className="tabular mt-1 text-[9px] font-bold leading-none"
                style={{ color: disabled ? 'var(--text-muted)' : low ? '#c2410c' : '#5b6470' }}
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
