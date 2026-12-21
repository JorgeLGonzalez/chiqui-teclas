import { describe, expect, it } from 'vitest';
import { GOLD } from '../config';
import { caught, goldLetters, isGold, turnedGold, type CatchCounts } from './gold';

describe('gold keys', () => {
  it('turns a key gold at the set number of catches, not before', () => {
    expect(isGold({}, 'A')).toBe(false);
    expect(isGold({ A: GOLD.catches - 1 }, 'A')).toBe(false);
    expect(isGold({ A: GOLD.catches }, 'A')).toBe(true);
    expect(isGold({ A: GOLD.catches + 40 }, 'A')).toBe(true);
  });

  it('lists the gold letters in Spanish alphabetical order', () => {
    const counts: CatchCounts = { O: GOLD.catches, Ñ: GOLD.catches, A: 99, N: GOLD.catches, B: 3 };
    expect(goldLetters(counts)).toEqual(['A', 'N', 'Ñ', 'O']);
    expect(goldLetters({})).toEqual([]);
  });

  it('counts a catch without changing the counts it was given', () => {
    const before: CatchCounts = { A: 2 };
    expect(caught(before, 'A')).toEqual({ A: 3 });
    expect(caught(before, 'E')).toEqual({ A: 2, E: 1 });
    expect(before).toEqual({ A: 2 });
  });

  it('knows the one catch that turns a key gold', () => {
    expect(turnedGold({ A: GOLD.catches - 1 }, 'A')).toBe(true);
    expect(turnedGold({ A: GOLD.catches - 2 }, 'A')).toBe(false);
    expect(turnedGold({ A: GOLD.catches }, 'A')).toBe(false);
    expect(turnedGold({}, 'A')).toBe(false);
  });
});
