/**
 * Best score per mode (SPEC: Redux slices). Updated at game over and
 * persisted to `localStorage` by the store's listener middleware.
 */
import { createSlice } from '@reduxjs/toolkit';
import type { Mode } from '../config';
import { gameOver } from './sessionSlice';

export type RecordsState = Readonly<Record<Mode, number>>;

export const DEFAULT_RECORDS: RecordsState = { relaxed: 0, challenge: 0 };

export const recordsSlice = createSlice({
  name: 'records',
  initialState: DEFAULT_RECORDS,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(gameOver, (state, action) => {
      const { mode, score } = action.payload;
      if (score > state[mode]) {
        state[mode] = score;
      }
    });
  },
});
