import type { Rules } from './types.js';

export const DEFAULT_RULES: Rules = {
  decks: 6,
  hitSoft17: true,
  blackjackPayout: 1.5,
  doubleRule: 'any',
  doubleAfterSplit: true,
  surrender: 'late',
  maxSplits: 3,
  resplitAces: false,
  hitSplitAces: false,
  peek: true,
  insuranceAllowed: true,
  insurancePayout: 2,
};

export interface RulePreset {
  id: string;
  name: string;
  description: string;
  rules: Rules;
}

/** Ready-made tables so a user never has to understand the maths to configure one. */
export const RULE_PRESETS: RulePreset[] = [
  {
    id: 'vegas-strip',
    name: 'Vegas Strip',
    description: '6 decks, dealer stands on soft 17, blackjack pays 3:2, double after split',
    rules: { ...DEFAULT_RULES, decks: 6, hitSoft17: false, surrender: 'none' },
  },
  {
    id: 'vegas-h17',
    name: 'Vegas H17',
    description: '6 decks, dealer hits soft 17, late surrender, blackjack pays 3:2',
    rules: { ...DEFAULT_RULES },
  },
  {
    id: 'atlantic-city',
    name: 'Atlantic City',
    description: '8 decks, dealer stands on soft 17, late surrender, double after split',
    rules: { ...DEFAULT_RULES, decks: 8, hitSoft17: false, surrender: 'late' },
  },
  {
    id: 'european',
    name: 'European (no hole card)',
    description: '6 decks, no hole card, double only on 9-11, no surrender',
    rules: {
      ...DEFAULT_RULES,
      decks: 6,
      peek: false,
      hitSoft17: false,
      doubleRule: '9-11',
      surrender: 'none',
      doubleAfterSplit: false,
    },
  },
  {
    id: 'single-deck',
    name: 'Single deck',
    description: '1 deck, dealer hits soft 17, blackjack pays 3:2, no surrender',
    rules: { ...DEFAULT_RULES, decks: 1, maxSplits: 1, surrender: 'none', doubleAfterSplit: false },
  },
  {
    id: 'single-deck-65',
    name: 'Single deck 6:5',
    description: '1 deck but blackjack only pays 6:5 — a much worse game than it looks',
    rules: {
      ...DEFAULT_RULES,
      decks: 1,
      blackjackPayout: 1.2,
      maxSplits: 1,
      surrender: 'none',
      doubleAfterSplit: false,
    },
  },
];

/** Clamp user supplied rules into a range the engine can actually evaluate. */
export function normaliseRules(rules: Rules): Rules {
  return {
    ...rules,
    decks: Math.min(8, Math.max(1, Math.round(rules.decks))),
    maxSplits: Math.min(3, Math.max(0, Math.round(rules.maxSplits))),
    blackjackPayout: Math.max(1, rules.blackjackPayout),
    insurancePayout: Math.max(1, rules.insurancePayout),
  };
}

/** Whether a hard total may be doubled under the table's double rule. */
export function canDoubleTotal(rule: Rules['doubleRule'], total: number, soft: boolean): boolean {
  switch (rule) {
    case 'any':
      return true;
    case 'none':
      return false;
    case '9-11':
      return !soft && total >= 9 && total <= 11;
    case '10-11':
      return !soft && total >= 10 && total <= 11;
  }
}

/** Short human readable summary, e.g. "6D · H17 · 3:2 · DAS · LS". */
export function describeRules(rules: Rules): string {
  const parts: string[] = [`${rules.decks}D`, rules.hitSoft17 ? 'H17' : 'S17'];
  parts.push(rules.blackjackPayout === 1.5 ? '3:2' : rules.blackjackPayout === 1.2 ? '6:5' : '1:1');
  if (rules.doubleRule === 'any') parts.push('DA2');
  else if (rules.doubleRule !== 'none') parts.push(`D${rules.doubleRule}`);
  if (rules.doubleAfterSplit) parts.push('DAS');
  if (rules.surrender === 'late') parts.push('LS');
  if (rules.surrender === 'early') parts.push('ES');
  if (!rules.peek) parts.push('ENHC');
  return parts.join(' · ');
}
