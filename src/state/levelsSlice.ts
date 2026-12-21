/**
 * The highest level reached in each mode on this device (SPEC: Redux slices;
 * Mechanics, Leveling up). Each game starts one level below it. Updated at
 * every level-up, since Relajado never ends, and persisted to `localStorage`
 * by the store's listener middleware. A parent can start both modes over
 * from level 1 in Setup.
 */
import { createSlice } from '@reduxjs/toolkit';
import type { Mode } from '../config';
import { leveledUp } from './sessionSlice';

export type LevelsState = Readonly<Record<Mode, number>>;

export const DEFAULT_LEVELS: LevelsState = { relaxed: 1, challenge: 1 };

export const levelsSlice = createSlice({
  name: 'levels',
  initialState: DEFAULT_LEVELS,
  reducers: {
    /** Setup's "start again from level 1", for both modes. */
    levelsReset: () => DEFAULT_LEVELS,
  },
  extraReducers: (builder) => {
    builder.addCase(leveledUp, (state, action) => {
      const { mode, level } = action.payload;
      if (level > state[mode]) {
        state[mode] = level;
      }
    });
  },
});

export const { levelsReset } = levelsSlice.actions;
