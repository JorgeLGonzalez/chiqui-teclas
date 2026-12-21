/**
 * The stickers she has earned on this device, and how many of each (SPEC:
 * Redux slices; Rewards, Sticker book). The sticker listener
 * (`stickerListener.ts`) earns them from the game's moments; persisted to
 * `localStorage` by the store's listener middleware.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { StickerCounts, StickerName, StickerReason } from '../logic/stickers';

export type StickersState = StickerCounts;

export interface StickerEarnedPayload {
  readonly sticker: StickerName;
  readonly reason: StickerReason;
}

export const stickersSlice = createSlice({
  name: 'stickers',
  initialState: {} as StickersState,
  reducers: {
    /** A sticker for the book, chosen by `nextSticker()`. The session slice keeps it for this game too. */
    stickerEarned(state, action: PayloadAction<StickerEarnedPayload>) {
      const { sticker } = action.payload;
      state[sticker] = (state[sticker] ?? 0) + 1;
    },
  },
});

export const { stickerEarned } = stickersSlice.actions;
