/**
 * What the page knows about the device, for tap mode's Automatic setting
 * (SPEC: Redux slices; Input, Tap mode). Not persisted: it's about this page.
 * `src/ui/deviceWatch.ts` fills it in from the browser.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { isTapMode, type TapDevice } from '../logic/tapMode';
import type { SettingsState } from './settingsSlice';

export type DeviceState = TapDevice;

export const DEFAULT_DEVICE: DeviceState = { coarsePointer: false, letterKeyPressed: false };

export const deviceSlice = createSlice({
  name: 'device',
  initialState: DEFAULT_DEVICE,
  reducers: {
    /** Whether the main pointer is a finger, `(pointer: coarse)`: when the page loads, and when it changes. */
    pointerChanged(state, action: PayloadAction<{ readonly coarse: boolean }>) {
      state.coarsePointer = action.payload.coarse;
    },
    /** A physical letter key was pressed. Automatic tap mode is off from now on, for the rest of the page. */
    letterKeyPressed(state) {
      state.letterKeyPressed = true;
    },
  },
});

export const { pointerChanged, letterKeyPressed } = deviceSlice.actions;

/** Whether tap mode is on now, from the setting and the device. A game keeps what it was when it started. */
export function selectTapMode(state: { readonly settings: SettingsState; readonly device: DeviceState }): boolean {
  return isTapMode(state.settings.tapMode, state.device);
}
