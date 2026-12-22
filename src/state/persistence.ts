/**
 * Saving and loading settings, records, levels, catches and stickers in `localStorage` (SPEC: Redux
 * slices). Saved data is checked field by field: a field that is missing or
 * not valid falls back to its default, and the other fields keep their saved
 * values. Storage that can't be read or written (private browsing, a full
 * quota, no `localStorage` at all) is treated as empty and never throws.
 */
import type { Mode } from '../config';
import type { CatchCounts } from '../logic/gold';
import type { Language } from '../logic/letterNames';
import { isLetter, type Letter } from '../logic/letters';
import { isStickerName, type StickerCounts, type StickerName } from '../logic/stickers';
import type { TapModeSetting } from '../logic/tapMode';
import { DEFAULT_LEVELS, type LevelsState } from './levelsSlice';
import { DEFAULT_RECORDS, type RecordsState } from './recordsSlice';
import {
  DEFAULT_SETTINGS,
  isUsableName,
  type KeyboardHintSetting,
  type LetterCase,
  type LetterSetChoice,
  type SettingsState,
  type VoiceChoice,
  type VoiceTiming,
} from './settingsSlice';

/** The subset of the Web Storage API the store uses. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const STORAGE_KEYS = {
  settings: 'chiqui-teclas:settings',
  records: 'chiqui-teclas:records',
  levels: 'chiqui-teclas:levels',
  /** How many times each letter has been caught, for the gold keys. */
  caught: 'chiqui-teclas:caught',
  /** How many of each sticker she has, for the sticker book. */
  stickers: 'chiqui-teclas:stickers',
  /** The anonymous visitor ID for usage analytics, made the first time a row goes out. */
  visitor: 'chiqui-teclas:visitor',
} as const;

// Every value of each union type. A `Record` over the type makes the compiler
// flag a value that's missing as well as one that isn't in the type.
const LANGUAGES = options<Language>({ es: true, en: true });
const LETTER_CASES = options<LetterCase>({ upper: true, lower: true });
const LETTER_SETS = options<LetterSetChoice>({
  all: true,
  vowels: true,
  homeRow: true,
  topRow: true,
  bottomRow: true,
  name: true,
});
const MODES = options<Mode>({ relaxed: true, challenge: true });
const VOICE_TIMINGS = options<VoiceTiming>({ off: true, onCatch: true });
const TAP_MODES = options<TapModeSetting>({ auto: true, on: true, off: true });
const KEYBOARD_HINTS = options<KeyboardHintSetting>({ off: true, on: true, always: true });

function options<T extends string>(all: Readonly<Record<T, true>>): readonly T[] {
  return Object.keys(all) as T[];
}

/** `localStorage`, or null where it's missing or the browser blocks it. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** `storage` to read but never write, so the playground can start from her data and change nothing. */
export function readOnly(storage: KeyValueStorage | null): KeyValueStorage | null {
  return storage === null ? null : { getItem: (key) => storage.getItem(key), setItem: () => undefined };
}

/** The parsed JSON at `key`, or undefined if there's none or it can't be read. */
function readJson(storage: KeyValueStorage | null, key: string): unknown {
  try {
    const text = storage?.getItem(key);
    return text === null || text === undefined ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Saves `value` as JSON at `key`. A failed write is dropped: losing a setting beats crashing the game. */
export function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage blocked.
  }
}

function asRecord(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((option) => option === value) ?? fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** A saved voice name, or null for Automático. Whether this device has it is checked when it speaks. */
function voiceName(value: unknown, fallback: string | null): string | null {
  return value === null || (typeof value === 'string' && value !== '') ? value : fallback;
}

function voiceChoice(value: unknown): VoiceChoice {
  const saved = asRecord(value);
  const d = DEFAULT_SETTINGS.voice;
  return { es: voiceName(saved.es, d.es), en: voiceName(saved.en, d.en) };
}

/** The saved settings, with each bad or missing field replaced by its default. */
export function loadSettings(storage: KeyValueStorage | null): SettingsState {
  const saved = asRecord(readJson(storage, STORAGE_KEYS.settings));
  const d = DEFAULT_SETTINGS;
  const hasEnye = bool(saved.hasEnye, d.hasEnye);
  const savedName = typeof saved.name === 'string' ? saved.name : d.name;
  const nameUsable = isUsableName(savedName, hasEnye);
  const name = nameUsable ? savedName : d.name;
  let letterSet = oneOf(LETTER_SETS, saved.letterSet, d.letterSet);
  if (letterSet === 'name' && !nameUsable) {
    // "My name" with no usable name: back to the default set.
    letterSet = d.letterSet;
  }
  return {
    language: oneOf(LANGUAGES, saved.language, d.language),
    letterCase: oneOf(LETTER_CASES, saved.letterCase, d.letterCase),
    letterSet,
    name,
    hasEnye,
    mode: oneOf(MODES, saved.mode, d.mode),
    voiceTiming: oneOf(VOICE_TIMINGS, saved.voiceTiming, d.voiceTiming),
    voice: voiceChoice(saved.voice),
    sound: bool(saved.sound, d.sound),
    keyboardHint: keyboardHint(saved.keyboardHint, d.keyboardHint),
    tapMode: oneOf(TAP_MODES, saved.tapMode, d.tapMode),
    usageStats: bool(saved.usageStats, d.usageStats),
  };
}

function bestScore(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

/** The saved best scores, with each bad or missing one replaced by 0. */
export function loadRecords(storage: KeyValueStorage | null): RecordsState {
  const saved = asRecord(readJson(storage, STORAGE_KEYS.records));
  return {
    relaxed: bestScore(saved.relaxed, DEFAULT_RECORDS.relaxed),
    challenge: bestScore(saved.challenge, DEFAULT_RECORDS.challenge),
  };
}

function level(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : fallback;
}

/** The saved highest level per mode, with each bad or missing one replaced by 1. */
export function loadLevels(storage: KeyValueStorage | null): LevelsState {
  const saved = asRecord(readJson(storage, STORAGE_KEYS.levels));
  return {
    relaxed: level(saved.relaxed, DEFAULT_LEVELS.relaxed),
    challenge: level(saved.challenge, DEFAULT_LEVELS.challenge),
  };
}

/** The saved catches per letter; an entry that isn't one of the game's letters with a whole count is dropped. */
export function loadCaught(storage: KeyValueStorage | null): CatchCounts {
  const counts: Partial<Record<Letter, number>> = {};
  for (const [key, count] of Object.entries(asRecord(readJson(storage, STORAGE_KEYS.caught)))) {
    if (isLetter(key) && typeof count === 'number' && Number.isSafeInteger(count) && count > 0) {
      counts[key] = count;
    }
  }
  return counts;
}

/** The saved stickers; an entry that isn't one of the book's stickers with a whole count is dropped. */
export function loadStickers(storage: KeyValueStorage | null): StickerCounts {
  const counts: Partial<Record<StickerName, number>> = {};
  for (const [key, count] of Object.entries(asRecord(readJson(storage, STORAGE_KEYS.stickers)))) {
    if (isStickerName(key) && typeof count === 'number' && Number.isSafeInteger(count) && count > 0) {
      counts[key] = count;
    }
  }
  return counts;
}

/** The keyboard hint setting; a saved true or false is from before "Always lit", and means on or off. */
function keyboardHint(value: unknown, fallback: KeyboardHintSetting): KeyboardHintSetting {
  if (value === true) return 'on';
  if (value === false) return 'off';
  return oneOf(KEYBOARD_HINTS, value, fallback);
}
