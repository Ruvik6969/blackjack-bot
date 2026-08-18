import type { Action } from '@bja/engine';

export type NumberFormat = 'percent' | 'decimal';

/** 0.3472 -> "34.7%" or "0.347", depending on the user's preference. */
export function formatProbability(value: number, mode: NumberFormat = 'percent', digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  if (mode === 'decimal') return value.toFixed(Math.max(digits + 2, 3));
  return `${(value * 100).toFixed(digits)}%`;
}

/** Expected value, always signed, because the sign is the whole point. */
export function formatEv(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}`;
}

export function formatSigned(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}`;
}

export function formatMoney(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatSignedMoney(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/** 1000000 -> "1M", 250000 -> "250K". */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1)}K`;
  return String(value);
}

export function formatCount(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(digits)}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function formatDateTime(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ACTION_KEYS: Record<Action, string> = {
  hit: 'action.hit',
  stand: 'action.stand',
  double: 'action.double',
  split: 'action.split',
  surrender: 'action.surrender',
};

export function actionKey(action: Action): string {
  return ACTION_KEYS[action];
}

/** Colour role for an action, kept in one place so every surface agrees. */
export function actionTone(action: Action): 'go' | 'stop' | 'push' | 'split' | 'fold' {
  switch (action) {
    case 'hit':
      return 'go';
    case 'stand':
      return 'stop';
    case 'double':
      return 'push';
    case 'split':
      return 'split';
    case 'surrender':
      return 'fold';
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
