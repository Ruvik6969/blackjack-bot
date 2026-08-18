import type { Action, HandShape, HandValue } from '@bja/engine';
import { handShape } from '@bja/engine';
import type { Language, TranslationKey, Translate } from '@/lib/i18n';

export type PluralNoun = 'hands' | 'rounds' | 'cards' | 'decks';

/**
 * "1 раздача", "3 раздачи", "12 раздач".
 *
 * Russian has three plural forms and English has two, so the category is chosen by
 * `Intl.PluralRules` rather than by an `n === 1` check — the latter is what produces
 * the "4 раздач" that immediately reads as a machine translation.
 */
export function pluralise(t: Translate, language: Language, noun: PluralNoun, count: number): string {
  const locale = language === 'ru' ? 'ru-RU' : 'en-GB';
  const category = new Intl.PluralRules(locale).select(count);
  // English only ever yields 'one' or 'other'; both languages fall back to the
  // 'many' form, which is the plain plural in English and the genitive in Russian.
  const suffix = category === 'one' ? 'one' : category === 'few' ? 'few' : 'many';
  return `${count} ${t(`plural.${noun}.${suffix}` as TranslationKey)}`;
}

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

const ACTION_KEYS: Record<Action, TranslationKey> = {
  hit: 'action.hit',
  stand: 'action.stand',
  double: 'action.double',
  split: 'action.split',
  surrender: 'action.surrender',
};

const ACTION_CODE_KEYS: Record<Action, TranslationKey> = {
  hit: 'action.hit.code',
  stand: 'action.stand.code',
  double: 'action.double.code',
  split: 'action.split.code',
  surrender: 'action.surrender.code',
};

const ACTION_EXPLAIN_KEYS: Record<Action, TranslationKey> = {
  hit: 'action.hit.explain',
  stand: 'action.stand.explain',
  double: 'action.double.explain',
  split: 'action.split.explain',
  surrender: 'action.surrender.explain',
};

/** The readable name of an action, in the user's language. */
export function actionKey(action: Action): TranslationKey {
  return ACTION_KEYS[action];
}

/** The Latin table-talk code (HIT, STAND…), shown beside the name when enabled. */
export function actionCodeKey(action: Action): TranslationKey {
  return ACTION_CODE_KEYS[action];
}

/** One line explaining what the action actually does, for anyone new to the game. */
export function actionExplainKey(action: Action): TranslationKey {
  return ACTION_EXPLAIN_KEYS[action];
}

const HAND_SHAPE_KEYS: Record<HandShape, TranslationKey> = {
  blackjack: 'hand.blackjack',
  bust: 'hand.bust',
  soft: 'hand.soft',
  hard: 'hand.hard',
};

/**
 * "Твёрдые 16" / "Hard 16". The engine only supplies the shape code, so the wording
 * — and the word order, which differs by language — lives here with the rest of the text.
 */
export function describeHandLocalised(value: HandValue, t: Translate): string {
  return t(HAND_SHAPE_KEYS[handShape(value)], { total: value.total });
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
