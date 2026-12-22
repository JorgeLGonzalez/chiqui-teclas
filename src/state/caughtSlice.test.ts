import { describe, expect, it } from 'vitest';
import { caughtReset, caughtSlice } from './caughtSlice';
import { hit } from './sessionSlice';

const reduce = caughtSlice.reducer;

describe('caught slice', () => {
  it('starts with no catches', () => {
    expect(reduce(undefined, { type: 'init' })).toEqual({});
  });

  it('counts each hit’s letter, in any game status', () => {
    let state = reduce(undefined, hit({ letter: 'A', score: 1, towardLevel: 0 }));
    state = reduce(state, hit({ letter: 'A', score: 2, towardLevel: 0 }));
    state = reduce(state, hit({ letter: 'Ñ', score: 3, towardLevel: 0 }));
    expect(state).toEqual({ A: 2, Ñ: 1 });
  });

  it('starts over', () => {
    expect(reduce({ A: 40, E: 3 }, caughtReset())).toEqual({});
  });
});
