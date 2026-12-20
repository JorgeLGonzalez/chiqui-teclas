/**
 * The parent's choices in Setup (SPEC: Redux slices; Screens, Setup).
 * Persisted to `localStorage` by the store's listener middleware.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Mode } from '../config';
import type { Language } from '../logic/letterNames';
import { nameLetters, type FixedLetterSet } from '../logic/letters';

export type LetterCase = 'upper' | 'lower';

/** When the voice speaks a letter's name: never, or when the letter is caught. */
export type VoiceTiming = 'off' | 'onCatch';

/** A fixed letter set, or "My name" (the letters of `SettingsState.name`). */
export type LetterSetChoice = FixedLetterSet | 'name';

export interface SettingsState {
  readonly language: Language;
  readonly letterCase: LetterCase;
  readonly letterSet: LetterSetChoice;
  /**
   * The name for "My name". Kept when another set is chosen, so it's there
   * next time. Always one that makes a set while `letterSet` is `'name'`.
   */
  readonly name: string;
  /** The "Keyboard has Ñ" toggle. */
  readonly hasEnye: boolean;
  readonly mode: Mode;
  readonly voiceTiming: VoiceTiming;
  readonly sound: boolean;
  readonly keyboardHint: boolean;
}

export const DEFAULT_SETTINGS: SettingsState = {
  language: 'es',
  letterCase: 'upper',
  letterSet: 'all',
  name: '',
  hasEnye: false,
  mode: 'relaxed',
  voiceTiming: 'onCatch',
  sound: true,
  keyboardHint: true,
};

/** True if `name` can be the "My name" set (SPEC: Letter sets). */
export function isUsableName(name: string, hasEnye: boolean): boolean {
  return nameLetters(name, hasEnye).kind === 'ok';
}

export const settingsSlice = createSlice({
  name: 'settings',
  initialState: DEFAULT_SETTINGS,
  reducers: {
    languageChanged(state, action: PayloadAction<Language>) {
      state.language = action.payload;
    },
    letterCaseChanged(state, action: PayloadAction<LetterCase>) {
      state.letterCase = action.payload;
    },
    /** Picks a fixed set. The saved name stays for later. */
    fixedLetterSetChosen(state, action: PayloadAction<FixedLetterSet>) {
      state.letterSet = action.payload;
    },
    /**
     * Picks "My name" with this name. A name that can't make a set (empty, or
     * no letters in it) changes nothing; Setup says why.
     */
    nameChosen(state, action: PayloadAction<string>) {
      if (isUsableName(action.payload, state.hasEnye)) {
        state.letterSet = 'name';
        state.name = action.payload;
      }
    },
    // Toggling Ñ never makes a usable name unusable: with it off, Ñ becomes N.
    hasEnyeChanged(state, action: PayloadAction<boolean>) {
      state.hasEnye = action.payload;
    },
    modeChanged(state, action: PayloadAction<Mode>) {
      state.mode = action.payload;
    },
    voiceTimingChanged(state, action: PayloadAction<VoiceTiming>) {
      state.voiceTiming = action.payload;
    },
    soundChanged(state, action: PayloadAction<boolean>) {
      state.sound = action.payload;
    },
    keyboardHintChanged(state, action: PayloadAction<boolean>) {
      state.keyboardHint = action.payload;
    },
  },
});

export const {
  languageChanged,
  letterCaseChanged,
  fixedLetterSetChosen,
  nameChosen,
  hasEnyeChanged,
  modeChanged,
  voiceTimingChanged,
  soundChanged,
  keyboardHintChanged,
} = settingsSlice.actions;
