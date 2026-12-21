import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS, levelsReset, levelsSlice, type LevelsState } from './levelsSlice';
import { leveledUp } from './sessionSlice';

const reduce = levelsSlice.reducer;

describe('levels slice', () => {
  it('starts both modes at level 1', () => {
    expect(reduce(undefined, { type: 'init' })).toEqual({ relaxed: 1, challenge: 1 });
  });

  it('raises the best level of the level-up’s mode only', () => {
    const state = reduce(DEFAULT_LEVELS, leveledUp({ mode: 'challenge', level: 2 }));
    expect(state).toEqual({ relaxed: 1, challenge: 2 });
  });

  it('never lowers a best level', () => {
    const best: LevelsState = { relaxed: 5, challenge: 3 };
    expect(reduce(best, leveledUp({ mode: 'relaxed', level: 4 }))).toBe(best);
  });

  it('starts both modes over from level 1', () => {
    expect(reduce({ relaxed: 5, challenge: 3 }, levelsReset())).toEqual(DEFAULT_LEVELS);
  });
});
