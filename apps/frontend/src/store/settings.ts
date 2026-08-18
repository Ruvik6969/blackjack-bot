import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_RULES, RANKS, RULE_PRESETS, type Rank, type Rules } from '@bja/engine';
import { detectLanguage, type Language } from '@/lib/i18n';
import type { NumberFormat } from '@/lib/format';
import { telegramUser } from '@/telegram/sdk';

export type BettingStrategyId = 'flat' | 'percentage' | 'kelly';

/** Surface palette. Written onto <html data-theme> and read by index.css. */
export type ThemeId = 'dark' | 'felt' | 'midnight' | 'black';

/** Accent hue. Written onto <html data-accent>. */
export type AccentId = 'blue' | 'gold' | 'emerald' | 'crimson' | 'violet';

/** Vertical rhythm. Written onto <html data-density>. */
export type DensityId = 'compact' | 'normal' | 'spacious';

/**
 * Which blocks appear on the table screen. Everything defaults to on; a user who
 * only wants the recommendation can switch the rest off and get a one-screen app.
 */
export interface PanelSettings {
  probabilities: boolean;
  actions: boolean;
  nextCard: boolean;
  deck: boolean;
}

export interface BankrollSettings {
  starting: number;
  current: number;
  baseBet: number;
  minBet: number;
  maxBet: number;
  strategy: BettingStrategyId;
  percentage: number;
  kellyFraction: number;
  /** Player edge per hand assumed by the bankroll maths, as a fraction of the bet. */
  edge: number;
}

export interface SettingsState {
  rules: Rules;
  presetId: string | null;
  /** Other seats at the table, so their cards can be tracked for deck composition. */
  otherPlayers: number;
  penetration: number;

  advanced: boolean;
  language: Language;
  haptics: boolean;
  animations: boolean;
  numberFormat: NumberFormat;

  theme: ThemeId;
  accent: AccentId;
  density: DensityId;
  /** Multiplier on the root font size, 0.9..1.25. */
  fontScale: number;
  /** Show HIT / STAND beside the translated action names. */
  showActionCodes: boolean;
  panels: PanelSettings;

  showCounting: boolean;
  countSystem: string;
  customTags: Record<Rank, number>;

  saveHistory: boolean;
  syncEnabled: boolean;

  bankroll: BankrollSettings;

  setRules: (patch: Partial<Rules>) => void;
  applyPreset: (presetId: string) => void;
  setBankroll: (patch: Partial<BankrollSettings>) => void;
  setPanel: (key: keyof PanelSettings, value: boolean) => void;
  setCustomTag: (rank: Rank, value: number) => void;
  set: <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => void;
  resetAll: () => void;
}

const HI_LO_TAGS: Record<Rank, number> = RANKS.reduce(
  (acc, rank) => {
    acc[rank] = rank === 'A' || rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K' ? -1 : Number(rank) <= 6 ? 1 : 0;
    return acc;
  },
  {} as Record<Rank, number>,
);

const defaults = {
  rules: DEFAULT_RULES,
  presetId: 'vegas-h17',
  otherPlayers: 0,
  penetration: 0.75,
  advanced: false,
  // Telegram tells us the user's language; outside Telegram fall back to the browser's.
  language: detectLanguage(
    telegramUser()?.language_code ?? (typeof navigator === 'undefined' ? undefined : navigator.language),
  ),
  haptics: true,
  animations: true,
  numberFormat: 'percent' as NumberFormat,
  theme: 'dark' as ThemeId,
  accent: 'blue' as AccentId,
  density: 'normal' as DensityId,
  fontScale: 1,
  showActionCodes: true,
  panels: { probabilities: true, actions: true, nextCard: true, deck: true } as PanelSettings,
  showCounting: true,
  countSystem: 'hi-lo',
  customTags: HI_LO_TAGS,
  saveHistory: true,
  syncEnabled: true,
  bankroll: {
    starting: 1000,
    current: 1000,
    baseBet: 25,
    minBet: 10,
    maxBet: 500,
    strategy: 'flat' as BettingStrategyId,
    percentage: 0.01,
    kellyFraction: 0.5,
    edge: -0.005,
  },
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,

      setRules: (patch) =>
        set((state) => ({
          rules: { ...state.rules, ...patch },
          // Any manual edit takes the table off its preset.
          presetId: null,
        })),

      applyPreset: (presetId) => {
        const preset = RULE_PRESETS.find((item) => item.id === presetId);
        if (!preset) return;
        set({ rules: { ...preset.rules }, presetId });
      },

      setBankroll: (patch) => set((state) => ({ bankroll: { ...state.bankroll, ...patch } })),

      setPanel: (key, value) => set((state) => ({ panels: { ...state.panels, [key]: value } })),

      setCustomTag: (rank, value) =>
        set((state) => ({ customTags: { ...state.customTags, [rank]: value } })),

      set: (key, value) => set({ [key]: value } as unknown as Partial<SettingsState>),

      resetAll: () => set({ ...defaults }),
    }),
    {
      name: 'bja.settings.v1',
      version: 1,
      partialize: (state) => {
        const { setRules, applyPreset, setBankroll, setPanel, setCustomTag, set, resetAll, ...rest } = state;
        return rest;
      },
      /*
       * Persisted state from an older build has none of the appearance keys, and a
       * missing `panels` object would crash the table screen on first render. Merging
       * the stored values *over* the defaults fills every gap without a migration.
       */
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<SettingsState>;
        return {
          ...current,
          ...stored,
          rules: { ...current.rules, ...(stored.rules ?? {}) },
          panels: { ...current.panels, ...(stored.panels ?? {}) },
          bankroll: { ...current.bankroll, ...(stored.bankroll ?? {}) },
        };
      },
    },
  ),
);

/** Everything the backend stores for this user, in one object. */
export function serialisableSettings(state: SettingsState): Record<string, unknown> {
  const { setRules, applyPreset, setBankroll, setPanel, setCustomTag, set, resetAll, ...rest } = state;
  return rest as unknown as Record<string, unknown>;
}
