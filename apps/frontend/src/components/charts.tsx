import { useMemo, useRef, useState, type ReactNode } from 'react';

/*
 * Charts are hand-rolled SVG: no charting library, so the bundle stays small enough
 * for a Mini App and every mark obeys the same spec.
 *
 * Shared rules, applied everywhere below:
 *   - 2px lines, recessive grid, thin marks
 *   - bars sit on the baseline with 4px rounded data-ends and a 2px surface gap
 *   - identity is never colour alone: every series is named in a legend or a label
 *   - one y axis, never two
 */

const AXIS = 'var(--axis)';
const GRID = 'var(--grid)';
const MUTED = 'var(--text-muted)';

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) return [min];
  const span = max - min;
  const rawStep = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalised = rawStep / magnitude;
  const step = (normalised >= 5 ? 10 : normalised >= 2 ? 5 : normalised >= 1 ? 2 : 1) * magnitude;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step * 0.001; value += step) ticks.push(Number(value.toFixed(10)));
  return ticks.length > 0 ? ticks : [min, max];
}

export interface LinePoint {
  x: number;
  y: number;
}

/**
 * Single-series line chart with a touch crosshair.
 * A single series needs no legend box — the title names it.
 */
export function LineChart({
  data,
  height = 150,
  colour = 'var(--series-1)',
  formatValue,
  formatX,
  label,
  zeroLine = false,
  area = true,
  domain,
}: {
  data: LinePoint[];
  height?: number;
  colour?: string;
  formatValue: (value: number) => string;
  formatX?: (value: number) => string;
  label: string;
  zeroLine?: boolean;
  area?: boolean;
  /** Hard y-axis bounds. Used for rates, where a tick above 100% would be nonsense. */
  domain?: [number, number];
}) {
  const width = 340;
  const padding = { top: 10, right: 8, bottom: 20, left: 42 };
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (data.length === 0) return null;
    const xs = data.map((point) => point.x);
    const ys = data.map((point) => point.y);
    let minY = Math.min(...ys);
    let maxY = Math.max(...ys);
    if (zeroLine) {
      minY = Math.min(minY, 0);
      maxY = Math.max(maxY, 0);
    }
    if (minY === maxY) {
      minY -= 1;
      maxY += 1;
    }
    const pad = (maxY - minY) * 0.08;
    minY -= pad;
    maxY += pad;
    if (domain) {
      minY = domain[0];
      maxY = domain[1];
    }
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const scaleX = (value: number): number =>
      padding.left + (maxX === minX ? plotWidth / 2 : ((value - minX) / (maxX - minX)) * plotWidth);
    const scaleY = (value: number): number =>
      padding.top + plotHeight - ((value - minY) / (maxY - minY)) * plotHeight;
    return { scaleX, scaleY, minY, maxY, minX, maxX, plotHeight, plotWidth };
  }, [data, height, zeroLine, domain]);

  if (!geometry || data.length === 0) {
    return (
      <div className="flex h-[150px] items-center justify-center text-[13px] text-ink-muted">—</div>
    );
  }

  const { scaleX, scaleY } = geometry;
  const path = data.map((point, index) => `${index === 0 ? 'M' : 'L'}${scaleX(point.x)},${scaleY(point.y)}`).join(' ');
  const areaPath =
    area && data.length > 1
      ? `${path} L${scaleX(data[data.length - 1].x)},${height - padding.bottom} L${scaleX(data[0].x)},${height - padding.bottom} Z`
      : null;
  const ticks = niceTicks(geometry.minY, geometry.maxY, 3);
  const active = hover === null ? null : data[Math.max(0, Math.min(data.length - 1, hover))];
  const last = data[data.length - 1];
  const gradientId = `area-${label.replace(/\W/g, '')}`;

  const onMove = (clientX: number): void => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = ((clientX - rect.left) / rect.width) * width;
    const value =
      geometry.minX + ((ratio - padding.left) / geometry.plotWidth) * (geometry.maxX - geometry.minX);
    let best = 0;
    let bestDistance = Infinity;
    data.forEach((point, index) => {
      const distance = Math.abs(point.x - value);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    setHover(best);
  };

  return (
    <div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full touch-pan-y"
        role="img"
        aria-label={`${label}. Latest ${formatValue(last.y)}.`}
        onPointerDown={(event) => onMove(event.clientX)}
        onPointerMove={(event) => {
          if (event.buttons > 0 || event.pointerType === 'mouse') onMove(event.clientX);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.28" />
            <stop offset="100%" stopColor={colour} stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={padding.left} x2={width - padding.right} y1={scaleY(tick)} y2={scaleY(tick)} stroke={GRID} strokeWidth="1" />
            <text x={padding.left - 6} y={scaleY(tick) + 3.5} textAnchor="end" fontSize="10" fill={MUTED} className="tabular">
              {formatValue(tick)}
            </text>
          </g>
        ))}

        {zeroLine && geometry.minY < 0 && geometry.maxY > 0 && (
          <line x1={padding.left} x2={width - padding.right} y1={scaleY(0)} y2={scaleY(0)} stroke={AXIS} strokeWidth="1" />
        )}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        <path d={path} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {data.length === 1 && <circle cx={scaleX(data[0].x)} cy={scaleY(data[0].y)} r="4" fill={colour} />}

        {active && (
          <g>
            <line
              x1={scaleX(active.x)}
              x2={scaleX(active.x)}
              y1={padding.top}
              y2={height - padding.bottom}
              stroke={AXIS}
              strokeWidth="1"
            />
            {/* 2px surface ring keeps the marker readable over the line and the area */}
            <circle cx={scaleX(active.x)} cy={scaleY(active.y)} r="5" fill={colour} stroke="var(--surface-1)" strokeWidth="2" />
          </g>
        )}

        <text x={padding.left} y={height - 6} fontSize="10" fill={MUTED} className="tabular">
          {formatX ? formatX(geometry.minX) : geometry.minX}
        </text>
        <text x={width - padding.right} y={height - 6} textAnchor="end" fontSize="10" fill={MUTED} className="tabular">
          {formatX ? formatX(geometry.maxX) : geometry.maxX}
        </text>
      </svg>

      <div className="mt-1 flex items-baseline justify-between text-[12px] text-ink-muted">
        <span>{label}</span>
        <span className="tabular font-semibold text-ink-secondary">
          {active ? `${formatX ? formatX(active.x) : active.x}: ${formatValue(active.y)}` : formatValue(last.y)}
        </span>
      </div>
    </div>
  );
}

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  /** Optional per-bar colour; defaults to the sequential blue used for magnitude. */
  colour?: string;
  emphasis?: boolean;
}

/**
 * Vertical bars for magnitude. One hue by default, because these encode "how much",
 * not "which one" — a rainbow here would imply a category difference that is not there.
 */
export function BarChart({
  data,
  height = 132,
  formatValue,
  ariaLabel,
  onSelect,
  selected,
}: {
  data: BarDatum[];
  height?: number;
  formatValue: (value: number) => string;
  ariaLabel: string;
  onSelect?: (key: string) => void;
  selected?: string | null;
}) {
  const width = 340;
  const padding = { top: 16, bottom: 22 };
  const max = Math.max(...data.map((item) => item.value), 0.0001);
  const gap = 2; // surface gap between adjacent bars
  const slot = width / data.length;
  const barWidth = Math.max(6, slot - gap * 2);
  const plotHeight = height - padding.top - padding.bottom;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={ariaLabel}>
      <line x1="0" x2={width} y1={height - padding.bottom} y2={height - padding.bottom} stroke={AXIS} strokeWidth="1" />
      {data.map((item, index) => {
        const barHeight = Math.max(item.value > 0 ? 3 : 0, (item.value / max) * plotHeight);
        const x = index * slot + (slot - barWidth) / 2;
        const y = height - padding.bottom - barHeight;
        const isSelected = selected === item.key;
        return (
          <g key={item.key} onClick={() => onSelect?.(item.key)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
            {/* Invisible hit area, larger than the mark itself */}
            <rect x={index * slot} y={0} width={slot} height={height} fill="transparent" />
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              rx="4"
              fill={item.colour ?? (item.emphasis ? 'var(--series-1)' : 'var(--seq-550)')}
              stroke={isSelected ? 'var(--text-primary)' : 'none'}
              strokeWidth={isSelected ? 1.5 : 0}
            />
            <text
              x={index * slot + slot / 2}
              y={y - 4}
              textAnchor="middle"
              fontSize="9"
              fill={MUTED}
              className="tabular"
            >
              {formatValue(item.value)}
            </text>
            <text
              x={index * slot + slot / 2}
              y={height - 7}
              textAnchor="middle"
              fontSize="11"
              fill="var(--text-secondary)"
              fontWeight="600"
            >
              {item.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  colour: string;
}

/**
 * Win / push / lose is a diverging encoding: two poles and a neutral middle.
 * Slices are separated by a 2px surface gap and every one is named with its value
 * in the legend, so the colours never have to carry the meaning on their own.
 */
export function DonutChart({
  slices,
  centreLabel,
  centreValue,
  size = 150,
}: {
  slices: DonutSlice[];
  centreLabel?: string;
  centreValue?: ReactNode;
  size?: number;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const radius = size / 2 - 12;
  const thickness = 18;
  const centre = size / 2;
  const gapDegrees = total > 0 ? 2 : 0;

  let angle = -90;
  const arcs = slices.map((slice) => {
    const share = total > 0 ? slice.value / total : 0;
    const sweep = share * 360;
    const start = angle + gapDegrees / 2;
    const end = angle + sweep - gapDegrees / 2;
    angle += sweep;
    if (sweep <= gapDegrees) return { ...slice, path: '' };
    const toPoint = (degrees: number, r: number): [number, number] => [
      centre + r * Math.cos((degrees * Math.PI) / 180),
      centre + r * Math.sin((degrees * Math.PI) / 180),
    ];
    const [x1, y1] = toPoint(start, radius);
    const [x2, y2] = toPoint(end, radius);
    const largeArc = end - start > 180 ? 1 : 0;
    return {
      ...slice,
      path: `M${x1},${y1} A${radius},${radius} 0 ${largeArc} 1 ${x2},${y2}`,
    };
  });

  return (
    <div className="flex items-center gap-4">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        className="shrink-0"
        role="img"
        aria-label={slices.map((slice) => `${slice.label} ${slice.value}`).join(', ')}
      >
        <circle cx={centre} cy={centre} r={radius} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} />
        {arcs.map((arc) =>
          arc.path ? (
            <path key={arc.key} d={arc.path} fill="none" stroke={arc.colour} strokeWidth={thickness} strokeLinecap="butt" />
          ) : null,
        )}
        {centreValue !== undefined && (
          <text x={centre} y={centre + 2} textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text-primary)">
            {centreValue}
          </text>
        )}
        {centreLabel && (
          <text x={centre} y={centre + 18} textAnchor="middle" fontSize="10" fill={MUTED}>
            {centreLabel}
          </text>
        )}
      </svg>
      <ul className="min-w-0 flex-1 space-y-2">
        {slices.map((slice) => (
          <li key={slice.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: slice.colour }} />
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-secondary">{slice.label}</span>
            <span className="tabular text-[14px] font-semibold">{slice.value}</span>
            <span className="tabular w-12 text-right text-[12px] text-ink-muted">
              {total > 0 ? `${((slice.value / total) * 100).toFixed(1)}%` : '—'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Compact trend line with no axes, for use inside a stat tile. */
export function Sparkline({
  data,
  colour = 'var(--series-1)',
  width = 120,
  height = 32,
}: {
  data: number[];
  colour?: string;
  width?: number;
  height?: number;
}) {
  if (data.length < 2) return <div style={{ height }} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const path = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * width;
      const y = height - 2 - ((value - min) / span) * (height - 4);
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" aria-hidden="true">
      <path d={path} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
