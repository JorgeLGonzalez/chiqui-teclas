import { describe, expect, it } from 'vitest';
import { DEFAULT_RECORDS, recordsSlice } from './recordsSlice';
import { gameOver } from './sessionSlice';

const reduce = recordsSlice.reducer;

describe('records slice', () => {
  it('starts with no best scores', () => {
    expect(reduce(undefined, { type: '@@init' })).toEqual({ relaxed: 0, challenge: 0 });
  });

  describe('at game over', () => {
    it('keeps a new best score for that mode only', () => {
      expect(reduce(DEFAULT_RECORDS, gameOver({ mode: 'challenge', score: 9 }))).toEqual({
        relaxed: 0,
        challenge: 9,
      });
    });

    it('keeps the old best when the score is lower or equal', () => {
      const best = { relaxed: 0, challenge: 9 };
      expect(reduce(best, gameOver({ mode: 'challenge', score: 4 }))).toBe(best);
      expect(reduce(best, gameOver({ mode: 'challenge', score: 9 }))).toBe(best);
    });
  });
});
