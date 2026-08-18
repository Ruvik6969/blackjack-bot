import { useMemo } from 'react';
import {
  analyzeHand,
  buildDeck,
  getSystem,
  readCount,
  type CountingReading,
  type HandAnalysis,
  type Rank,
} from '@bja/engine';
import { createTranslator, type Translate } from '@/lib/i18n';
import { useSettings } from '@/store/settings';
import { useTable } from '@/store/table';

export function useT(): Translate {
  const language = useSettings((state) => state.language);
  return useMemo(() => createTranslator(language), [language]);
}

export interface TableAnalysis {
  analysis: HandAnalysis;
  deckInvalid: Rank[];
  count: CountingReading | null;
  activeHandIndex: number;
  fromSplit: boolean;
}

/**
 * The single place the engine is called for the live table.
 *
 * Memoised on the cards themselves, so typing a card runs the solver exactly once
 * and every panel below reads the same numbers.
 */
export function useTableAnalysis(): TableAnalysis {
  const rules = useSettings((state) => state.rules);
  const showCounting = useSettings((state) => state.showCounting);
  const countSystem = useSettings((state) => state.countSystem);
  const customTags = useSettings((state) => state.customTags);

  const discarded = useTable((state) => state.discarded);
  const dealerCards = useTable((state) => state.dealerCards);
  const hands = useTable((state) => state.hands);
  const otherHands = useTable((state) => state.otherHands);
  const focus = useTable((state) => state.focus);
  const splitsUsed = useTable((state) => state.splitsUsed);

  const activeHandIndex = focus.kind === 'hand' ? focus.index : 0;

  const seenKey = useMemo(
    () => [discarded.join(''), dealerCards.join(''), hands.map((hand) => hand.join('')).join('|'), otherHands.map((hand) => hand.join('')).join('|')].join('/'),
    [discarded, dealerCards, hands, otherHands],
  );

  const deck = useMemo(() => {
    const seen: Rank[] = [...discarded, ...dealerCards, ...hands.flat(), ...otherHands.flat()];
    return buildDeck(rules.decks, seen);
    // seenKey captures every card; listing it keeps the solver from rerunning on unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules.decks, seenKey]);

  const analysis = useMemo(
    () =>
      analyzeHand({
        rules,
        playerCards: hands[activeHandIndex] ?? [],
        dealerCards,
        deck,
        splitsUsed,
        fromSplit: hands.length > 1,
      }),
    [rules, hands, activeHandIndex, dealerCards, deck, splitsUsed],
  );

  const count = useMemo(() => {
    if (!showCounting) return null;
    const system = getSystem(countSystem, countSystem === 'custom' ? customTags : undefined);
    return readCount(system, deck);
  }, [showCounting, countSystem, customTags, deck]);

  return {
    analysis,
    deckInvalid: deck.invalid,
    count,
    activeHandIndex,
    fromSplit: hands.length > 1,
  };
}
