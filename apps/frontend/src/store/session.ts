import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Rules } from '@bja/engine';
import { api, apiConfigured, type StoredHand } from '@/api/client';

export type HandResult = 'win' | 'lose' | 'push' | 'blackjack' | 'surrender';

export interface HandDetail {
  playerTotal: number;
  playerSoft: boolean;
  dealerBust: number;
  win: number;
  push: number;
  lose: number;
  bustNextCard: number;
  decksRemaining: number;
  actions: { action: string; ev: number; win: number; push: number; lose: number }[];
}

export interface RecordedHand {
  id: string;
  playedAt: string;
  playerCards: string;
  dealerCards: string;
  action: string;
  recommended: string | null;
  result: HandResult;
  bet: number;
  payout: number;
  ev: number;
  trueCount: number | null;
  rules: Rules;
  detail: HandDetail | null;
}

export type SyncState = 'unknown' | 'online' | 'offline' | 'disabled';

export interface SessionStats {
  hands: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  doubles: number;
  splits: number;
  surrenders: number;
  net: number;
  wagered: number;
  winRate: number;
  loseRate: number;
  pushRate: number;
  decidedWinRate: number;
  averageResult: number;
  averageEv: number;
  realisedEdge: number;
  biggestWin: number;
  biggestLoss: number;
  maxDrawdown: number;
  curve: { index: number; bankroll: number }[];
  winRateCurve: { index: number; value: number }[];
  evCurve: { index: number; value: number }[];
}

export interface SessionState {
  hands: RecordedHand[];
  sync: SyncState;
  lastError: string | null;
  addHand: (hand: Omit<RecordedHand, 'id' | 'playedAt'> & { playedAt?: string }) => RecordedHand;
  removeHand: (id: string) => void;
  clear: () => void;
  pullFromServer: () => Promise<void>;
  setSync: (sync: SyncState) => void;
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function toStored(hand: RecordedHand): Omit<StoredHand, 'id'> {
  return {
    playedAt: hand.playedAt,
    playerCards: hand.playerCards,
    dealerCards: hand.dealerCards,
    action: hand.action,
    recommended: hand.recommended,
    result: hand.result,
    bet: hand.bet,
    payout: hand.payout,
    ev: hand.ev,
    trueCount: hand.trueCount,
    rules: hand.rules as unknown as Record<string, unknown>,
    detail: hand.detail as unknown as Record<string, unknown>,
  };
}

function fromStored(hand: StoredHand): RecordedHand {
  return {
    id: hand.id,
    playedAt: hand.playedAt,
    playerCards: hand.playerCards,
    dealerCards: hand.dealerCards,
    action: hand.action,
    recommended: hand.recommended,
    result: hand.result as HandResult,
    bet: hand.bet,
    payout: hand.payout,
    ev: hand.ev,
    trueCount: hand.trueCount,
    rules: hand.rules as Rules,
    detail: hand.detail as HandDetail | null,
  };
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      hands: [],
      sync: apiConfigured ? 'unknown' : 'disabled',
      lastError: null,

      addHand: (input) => {
        const hand: RecordedHand = { id: newId(), playedAt: new Date().toISOString(), ...input };
        set((state) => ({ hands: [hand, ...state.hands].slice(0, 2000) }));
        if (apiConfigured && get().sync !== 'disabled') {
          void api
            .createHand(toStored(hand))
            .then(() => set({ sync: 'online', lastError: null }))
            // The hand is already saved locally, so a failed sync is not a lost hand.
            .catch((error: unknown) =>
              set({ sync: 'offline', lastError: error instanceof Error ? error.message : 'sync failed' }),
            );
        }
        return hand;
      },

      removeHand: (id) => {
        set((state) => ({ hands: state.hands.filter((hand) => hand.id !== id) }));
        if (apiConfigured && get().sync === 'online') void api.deleteHand(id).catch(() => set({ sync: 'offline' }));
      },

      clear: () => {
        set({ hands: [] });
        if (apiConfigured && get().sync === 'online') void api.clearHands().catch(() => set({ sync: 'offline' }));
      },

      pullFromServer: async () => {
        if (!apiConfigured) {
          set({ sync: 'disabled' });
          return;
        }
        try {
          const response = await api.listHands(500);
          set({ hands: response.hands.map(fromStored), sync: 'online', lastError: null });
        } catch (error: unknown) {
          set({ sync: 'offline', lastError: error instanceof Error ? error.message : 'could not reach the server' });
        }
      },

      setSync: (sync) => set({ sync }),
    }),
    {
      name: 'bja.session.v1',
      version: 1,
      partialize: (state) => ({ hands: state.hands }),
    },
  ),
);

/**
 * Session statistics, computed from the recorded hands.
 * The oldest hand comes first here, because every curve is chronological.
 */
export function computeStats(hands: RecordedHand[]): SessionStats {
  const ordered = [...hands].reverse();
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  let blackjacks = 0;
  let doubles = 0;
  let splits = 0;
  let surrenders = 0;
  let net = 0;
  let wagered = 0;
  let evSum = 0;
  let biggestWin = 0;
  let biggestLoss = 0;
  let bankroll = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const curve: { index: number; bankroll: number }[] = [];
  const winRateCurve: { index: number; value: number }[] = [];
  const evCurve: { index: number; value: number }[] = [];

  ordered.forEach((hand, index) => {
    if (hand.result === 'win') wins++;
    else if (hand.result === 'blackjack') {
      wins++;
      blackjacks++;
    } else if (hand.result === 'push') pushes++;
    else if (hand.result === 'surrender') {
      losses++;
      surrenders++;
    } else losses++;

    if (hand.action === 'double') doubles++;
    if (hand.action === 'split') splits++;

    net += hand.payout;
    wagered += hand.bet;
    evSum += hand.ev;
    if (hand.payout > biggestWin) biggestWin = hand.payout;
    if (hand.payout < biggestLoss) biggestLoss = hand.payout;

    bankroll += hand.payout;
    if (bankroll > peak) peak = bankroll;
    else if (peak - bankroll > maxDrawdown) maxDrawdown = peak - bankroll;

    curve.push({ index: index + 1, bankroll });
    winRateCurve.push({ index: index + 1, value: wins / (index + 1) });
    evCurve.push({ index: index + 1, value: evSum / (index + 1) });
  });

  const total = ordered.length;
  const decided = wins + losses;
  return {
    hands: total,
    wins,
    losses,
    pushes,
    blackjacks,
    doubles,
    splits,
    surrenders,
    net,
    wagered,
    winRate: total > 0 ? wins / total : 0,
    loseRate: total > 0 ? losses / total : 0,
    pushRate: total > 0 ? pushes / total : 0,
    decidedWinRate: decided > 0 ? wins / decided : 0,
    averageResult: total > 0 ? net / total : 0,
    averageEv: total > 0 ? evSum / total : 0,
    realisedEdge: wagered > 0 ? net / wagered : 0,
    biggestWin,
    biggestLoss,
    maxDrawdown,
    curve,
    winRateCurve,
    evCurve,
  };
}

export function handsToCsv(hands: RecordedHand[]): string {
  const header = [
    'playedAt',
    'playerCards',
    'dealerCards',
    'action',
    'recommended',
    'result',
    'bet',
    'payout',
    'ev',
    'trueCount',
    'decks',
    'hitSoft17',
    'blackjackPayout',
  ];
  const escape = (value: unknown): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [...hands].reverse().map((hand) =>
    [
      hand.playedAt,
      hand.playerCards,
      hand.dealerCards,
      hand.action,
      hand.recommended ?? '',
      hand.result,
      hand.bet,
      hand.payout,
      hand.ev.toFixed(4),
      hand.trueCount ?? '',
      hand.rules?.decks ?? '',
      hand.rules?.hitSoft17 ?? '',
      hand.rules?.blackjackPayout ?? '',
    ]
      .map(escape)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}
