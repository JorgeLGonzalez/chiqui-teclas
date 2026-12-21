import { describe, expect, it } from 'vitest';
import { stickerEarned, stickersSlice } from './stickersSlice';

const reduce = stickersSlice.reducer;

describe('stickers slice', () => {
  it('starts with none, and counts each sticker earned', () => {
    let state = reduce(undefined, { type: 'init' });
    expect(state).toEqual({});
    state = reduce(state, stickerEarned({ sticker: 'sol', reason: 'run' }));
    state = reduce(state, stickerEarned({ sticker: 'sol', reason: 'level' }));
    state = reduce(state, stickerEarned({ sticker: 'luna', reason: 'best' }));
    expect(state).toEqual({ sol: 2, luna: 1 });
  });
});
