/**
 * The parent's choices in Setup (SPEC: Redux slices; Screens, Setup).
 * Persisted to `localStorage` by the store's listener middleware.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { KeyboardHintSetting } from '../logic/hint';
import type { Mode } from '../config';
import type { Language } from '../logic/letterNames';
import { letterSet, nameLetters, type FixedLetterSet, type Letter } from '../logic/letters';
import type { TapModeSetting } from '../logic/tapMode';

export type LetterCase = 'upper' | 'lower';

/** When the voice speaks a letter's name: never, or when the letter is caught. */
export type VoiceTiming = 'off' | 'onCatch';

/**
 * The voice chosen for each language, by its name, or null for Automático
 * (the ranking's pick). A chosen voice this device doesn't have counts as
 * Automático (SPEC: Choosing the voice).
 */
export type VoiceChoice = Readonly<Record<Language, string | null>>;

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
  readonly voice: VoiceChoice;
  readonly sound: boolean;
  /**
   * The keyboard hint (SPEC: Mechanics, Keyboard hint): off; on, with its help
   * fading as she levels up (the default); or always lit, at every level.
   */
  readonly keyboardHint: KeyboardHintSetting;
  /** Tap mode: Automatic, On or Off (SPEC: Input, Tap mode). */
  readonly tapMode: TapModeSetting;
  /** Whether usage rows go to the family's sheet (SPEC: Analytics). On by default. */
  readonly usageStats: boolean;
}

export type { KeyboardHintSetting };

export const DEFAULT_SETTINGS: SettingsState = {
  language: 'es',
  letterCase: 'upper',
  letterSet: 'all',
  name: '',
  hasEnye: false,
  mode: 'relaxed',
  voiceTiming: 'onCatch',
  voice: { es: null, en: null },
  sound: true,
  keyboardHint: 'on',
  tapMode: 'auto',
  usageStats: true,
};

/** True if `name` can be the "My name" set (SPEC: Letter sets). */
export function isUsableName(name: string, hasEnye: boolean): boolean {
  return nameLetters(name, hasEnye).kind === 'ok';
}

/**
 * The letters a game with these settings uses. "My name" with a name that
 * can't make a set (which the slice never allows) falls back to all letters.
 */
export function activeLetters(settings: SettingsState): readonly Letter[] {
  if (settings.letterSet !== 'name') {
    return letterSet(settings.letterSet, settings.hasEnye);
  }
  const name = nameLetters(settings.name, settings.hasEnye);
  return name.kind === 'ok' ? name.letters : letterSet('all', settings.hasEnye);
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
    /** Picks a voice for a language by name, or Automático with null. */
    voiceChosen(state, action: PayloadAction<{ language: Language; voice: string | null }>) {
      state.voice[action.payload.language] = action.payload.voice;
    },
    soundChanged(state, action: PayloadAction<boolean>) {
      state.sound = action.payload;
    },
    keyboardHintChanged(state, action: PayloadAction<KeyboardHintSetting>) {
      state.keyboardHint = action.payload;
    },
    tapModeChanged(state, action: PayloadAction<TapModeSetting>) {
      state.tapMode = action.payload;
    },
    usageStatsChanged(state, action: PayloadAction<boolean>) {
      state.usageStats = action.payload;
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
  voiceChosen,
  soundChanged,
  keyboardHintChanged,
  tapModeChanged,
  usageStatsChanged,
} = settingsSlice.actions;
