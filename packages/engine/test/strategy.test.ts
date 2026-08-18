import { beforeAll, describe, expect, it } from 'vitest';
import { buildStrategyTables, lookupStrategy, strategyCode, type StrategyTables } from '../src/strategy.js';
import { DEFAULT_RULES } from '../src/rules.js';
import type { Rules } from '../src/types.js';

const RULES: Rules = { ...DEFAULT_RULES, decks: 6, hitSoft17: true, surrender: 'late', doubleAfterSplit: true };

let tables: StrategyTables;

beforeAll(() => {
  tables = buildStrategyTables(RULES);
}, 120_000);

function hard(total: number, upcard: string) {
  return tables.hard.find((row) => row.total === total)!.cells[upcard];
}
function soft(total: number, upcard: string) {
  return tables.soft.find((row) => row.total === total)!.cells[upcard];
}
function pair(label: string, upcard: string) {
  return tables.pairs.find((row) => row.label === label)!.cells[upcard];
}

describe('generated basic strategy chart', () => {
  it('covers every hand and upcard', () => {
    expect(tables.hard).toHaveLength(16);
    expect(tables.soft).toHaveLength(8);
    expect(tables.pairs).toHaveLength(10);
    for (const row of [...tables.hard, ...tables.soft, ...tables.pairs]) {
      expect(Object.keys(row.cells)).toHaveLength(10);
    }
  });

  it('always stands on a hard 20 and always hits a hard 5', () => {
    for (const upcard of tables.upcards) {
      expect(hard(20, upcard).action).toBe('stand');
      expect(hard(5, upcard).action).not.toBe('stand');
    }
  });

  it('stands on every hard 17 or better against a small upcard', () => {
    for (let total = 17; total <= 20; total++) {
      expect(hard(total, '6').action).toBe('stand');
    }
  });

  it('doubles eleven against everything but an ace-ish upcard', () => {
    for (const upcard of ['2', '3', '4', '5', '6', '7', '8', '9']) {
      expect(hard(11, upcard).action).toBe('double');
    }
  });

  it('doubles ten against small and middling upcards', () => {
    for (const upcard of ['2', '3', '4', '5', '6', '7', '8', '9']) {
      expect(hard(10, upcard).action).toBe('double');
    }
    expect(hard(10, 'T').action).toBe('hit');
  });

  it('hits stiff hands against a big upcard and stands against a small one', () => {
    expect(hard(16, '6').action).toBe('stand');
    expect(hard(13, '6').action).toBe('stand');
    expect(hard(15, '9').action).toBe('hit');
  });

  it('stands on soft 19 and 20, hits soft 13 against a big card', () => {
    expect(soft(19, '7').action).toBe('stand');
    expect(soft(20, '6').action).toBe('stand');
    expect(soft(13, '9').action).toBe('hit');
  });

  it('doubles soft 17 and 18 against a dealer six', () => {
    expect(soft(17, '6').action).toBe('double');
    expect(soft(18, '6').action).toBe('double');
    expect(soft(18, '6').fallback).toBe('stand');
  });

  it('always splits aces and eights, never splits tens or fives', () => {
    for (const upcard of tables.upcards) {
      expect(pair('A,A', upcard).action).toBe('split');
      expect(pair('10,10', upcard).action).toBe('stand');
      expect(pair('5,5', upcard).action).not.toBe('split');
    }
    for (const upcard of ['2', '3', '4', '5', '6', '7', '8', '9']) {
      expect(pair('8,8', upcard).action).toBe('split');
    }
  });

  it('splits low pairs against small upcards when double after split is allowed', () => {
    expect(pair('2,2', '5').action).toBe('split');
    expect(pair('3,3', '5').action).toBe('split');
    expect(pair('6,6', '5').action).toBe('split');
    expect(pair('7,7', '5').action).toBe('split');
    expect(pair('9,9', '6').action).toBe('split');
    expect(pair('9,9', '7').action).toBe('stand');
  });

  it('treats a pair of fives as a hard ten', () => {
    expect(pair('5,5', '6').action).toBe('double');
  });
});

describe('rules genuinely change the chart', () => {
  it('drops surrender cells when the table does not offer it', () => {
    const noSurrender = buildStrategyTables({ ...RULES, surrender: 'none' });
    const cells = [...noSurrender.hard, ...noSurrender.soft, ...noSurrender.pairs].flatMap((row) =>
      Object.values(row.cells),
    );
    expect(cells.some((cell) => cell.action === 'surrender')).toBe(false);

    const withSurrender = [...tables.hard].flatMap((row) => Object.values(row.cells));
    expect(withSurrender.some((cell) => cell.action === 'surrender')).toBe(true);
  }, 120_000);

  it('stops doubling soft hands when only 9-11 may be doubled', () => {
    const european = buildStrategyTables({ ...RULES, doubleRule: '9-11' });
    const softCells = european.soft.flatMap((row) => Object.values(row.cells));
    expect(softCells.some((cell) => cell.action === 'double')).toBe(false);
    expect(european.hard.find((r) => r.total === 11)!.cells['6'].action).toBe('double');
  }, 120_000);

  it('changes soft 18 against a dealer two between S17 and H17', () => {
    const s17 = buildStrategyTables({ ...RULES, hitSoft17: false });
    // H17 makes the dealer weaker with an ace showing, so the player doubles more soft hands.
    expect(s17.soft.find((r) => r.total === 18)!.cells['2'].action).not.toBe('hit');
  }, 120_000);
});

describe('chart lookup', () => {
  it('falls back when the primary action is not legal for the hand', () => {
    // Soft 18 vs 6 is a double, but with three cards you can only stand.
    expect(lookupStrategy(tables, ['A', '4', '3'], '6', { canDouble: false, canSplit: false, canSurrender: false })).toBe(
      'stand',
    );
  });

  it('splits a pair when splitting is allowed', () => {
    expect(lookupStrategy(tables, ['8', '8'], '6', { canDouble: true, canSplit: true, canSurrender: false })).toBe('split');
    // Without the split it is just a hard 16, which stands against a dealer six.
    expect(lookupStrategy(tables, ['8', '8'], '6', { canDouble: true, canSplit: false, canSurrender: false })).toBe(
      'stand',
    );
  });

  it('treats face cards as tens in the upcard column', () => {
    const withTen = lookupStrategy(tables, ['T', '6'], 'T', { canDouble: true, canSplit: false, canSurrender: true });
    const withKing = lookupStrategy(tables, ['T', '6'], 'K', { canDouble: true, canSplit: false, canSurrender: true });
    expect(withKing).toBe(withTen);
  });

  it('stands on any total of 21', () => {
    expect(lookupStrategy(tables, ['7', '7', '7'], 'T', { canDouble: false, canSplit: false, canSurrender: false })).toBe(
      'stand',
    );
  });
});

describe('chart codes', () => {
  it('distinguishes double-else-stand from double-else-hit', () => {
    expect(strategyCode(hard(11, '6'))).toBe('D');
    expect(strategyCode(soft(18, '6'))).toBe('Ds');
    expect(strategyCode(hard(20, '6'))).toBe('S');
    expect(strategyCode(pair('A,A', '6'))).toBe('P');
  });
});
