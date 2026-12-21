/**
 * How many times each letter has been caught on this device, for the gold
 * keys (SPEC: Redux slices; Rewards, Gold keys). Counted at every hit, over
 * every game and both modes, and persisted to `localStorage` by the store's
 * listener middleware. A parent can start them over in Setup.
 */
import { createSlice } from '@reduxjs/toolkit';
import { caught, type CatchCounts } from '../logic/gold';
import { hit } from './sessionSlice';

export type CaughtState = CatchCounts;

export const caughtSlice = createSlice({
  name: 'caught',
  initialState: {} as CaughtState,
  reducers: {
    /** Setup's "start over" for the gold keys. */
    caughtReset: (): CaughtState => ({}),
  },
  extraReducers: (builder) => {
    builder.addCase(hit, (state, action) => caught(state, action.payload.letter));
  },
});

export const { caughtReset } = caughtSlice.actions;
