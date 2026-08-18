import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Rank } from '@bja/engine';

export type FocusTarget =
  | { kind: 'dealer' }
  | { kind: 'hand'; index: number }
  | { kind: 'other'; index: number };

interface Snapshot {
  dealerCards: Rank[];
  hands: Rank[][];
  otherHands: Rank[][];
  discarded: Rank[];
  focus: FocusTarget;
}

export interface TableState extends Snapshot {
  /** Bet on the current round, used when the result is recorded. */
  bet: number;
  /** Splits taken this round, which the engine needs to enforce the table limit. */
  splitsUsed: number;
  history: Snapshot[];

  addCard: (rank: Rank) => void;
  removeLast: (target?: FocusTarget) => void;
  setFocus: (focus: FocusTarget) => void;
  setBet: (bet: number) => void;
  splitHand: () => void;
  setOtherPlayerCount: (count: number) => void;
  nextRound: () => void;
  resetShoe: () => void;
  undo: () => void;
  /** Every card removed from the shoe: previous rounds plus everything on the table now. */
  allSeen: () => Rank[];
  currentHand: () => Rank[];
}

const emptyRound = (): Pick<Snapshot, 'dealerCards' | 'hands' | 'otherHands' | 'focus'> => ({
  dealerCards: [],
  hands: [[]],
  otherHands: [],
  focus: { kind: 'dealer' },
});

function snapshot(state: TableState): Snapshot {
  return {
    dealerCards: [...state.dealerCards],
    hands: state.hands.map((hand) => [...hand]),
    otherHands: state.otherHands.map((hand) => [...hand]),
    discarded: [...state.discarded],
    focus: state.focus,
  };
}

/**
 * Where the next tapped card should go.
 *
 * The dealer upcard comes first, then the player's two cards; after that the focus
 * stays put so extra cards keep landing in the same hand. This is what makes a whole
 * round enterable in a couple of seconds.
 */
function advanceFocus(state: Snapshot): FocusTarget {
  if (state.focus.kind === 'dealer' && state.dealerCards.length >= 1) {
    return { kind: 'hand', index: 0 };
  }
  return state.focus;
}

export const useTable = create<TableState>()(
  persist(
    (set, get) => ({
      ...emptyRound(),
      discarded: [],
      bet: 25,
      splitsUsed: 0,
      history: [],

      addCard: (rank) =>
        set((state) => {
          const previous = snapshot(state);
          const focus = state.focus;
          const next: Partial<TableState> = { history: [...state.history.slice(-29), previous] };

          if (focus.kind === 'dealer') {
            next.dealerCards = [...state.dealerCards, rank];
          } else if (focus.kind === 'hand') {
            next.hands = state.hands.map((hand, index) => (index === focus.index ? [...hand, rank] : hand));
          } else {
            next.otherHands = state.otherHands.map((hand, index) =>
              index === focus.index ? [...hand, rank] : hand,
            );
          }

          const merged = { ...state, ...next } as TableState;
          next.focus = advanceFocus(merged);
          return next;
        }),

      removeLast: (target) =>
        set((state) => {
          const focus = target ?? state.focus;
          const previous = snapshot(state);
          const next: Partial<TableState> = { history: [...state.history.slice(-29), previous] };
          if (focus.kind === 'dealer') next.dealerCards = state.dealerCards.slice(0, -1);
          else if (focus.kind === 'hand') {
            next.hands = state.hands.map((hand, index) => (index === focus.index ? hand.slice(0, -1) : hand));
          } else {
            next.otherHands = state.otherHands.map((hand, index) =>
              index === focus.index ? hand.slice(0, -1) : hand,
            );
          }
          return next;
        }),

      setFocus: (focus) => set({ focus }),
      setBet: (bet) => set({ bet: Math.max(0, bet) }),

      splitHand: () =>
        set((state) => {
          const active = state.focus.kind === 'hand' ? state.focus.index : 0;
          const hand = state.hands[active];
          if (!hand || hand.length !== 2 || hand[0] !== hand[1]) return {};
          const hands = state.hands.map((item, index) => (index === active ? [item[0]] : item));
          hands.splice(active + 1, 0, [hand[1]]);
          return {
            history: [...state.history.slice(-29), snapshot(state)],
            hands,
            splitsUsed: state.splitsUsed + 1,
            focus: { kind: 'hand', index: active },
          };
        }),

      setOtherPlayerCount: (count) =>
        set((state) => {
          const target = Math.max(0, Math.min(6, count));
          const otherHands = state.otherHands.slice(0, target);
          while (otherHands.length < target) otherHands.push([]);
          const focus =
            state.focus.kind === 'other' && state.focus.index >= target ? { kind: 'dealer' as const } : state.focus;
          return { otherHands, focus };
        }),

      nextRound: () =>
        set((state) => ({
          discarded: [...state.discarded, ...state.dealerCards, ...state.hands.flat(), ...state.otherHands.flat()],
          ...emptyRound(),
          otherHands: state.otherHands.map(() => []),
          splitsUsed: 0,
          history: [],
        })),

      resetShoe: () =>
        set((state) => ({
          discarded: [],
          ...emptyRound(),
          otherHands: state.otherHands.map(() => []),
          splitsUsed: 0,
          history: [],
        })),

      undo: () =>
        set((state) => {
          const previous = state.history[state.history.length - 1];
          if (!previous) return {};
          return { ...previous, history: state.history.slice(0, -1) };
        }),

      allSeen: () => {
        const state = get();
        return [...state.discarded, ...state.dealerCards, ...state.hands.flat(), ...state.otherHands.flat()];
      },

      currentHand: () => {
        const state = get();
        const index = state.focus.kind === 'hand' ? state.focus.index : 0;
        return state.hands[index] ?? state.hands[0] ?? [];
      },
    }),
    {
      name: 'bja.table.v1',
      version: 1,
      partialize: (state) => ({
        discarded: state.discarded,
        dealerCards: state.dealerCards,
        hands: state.hands,
        otherHands: state.otherHands,
        bet: state.bet,
        splitsUsed: state.splitsUsed,
        focus: state.focus,
      }),
    },
  ),
);
