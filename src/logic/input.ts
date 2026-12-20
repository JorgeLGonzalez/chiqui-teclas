/**
 * Turning a key press into something the game acts on, and deciding whether a
 * letter is a hit (SPEC: Input). Pure: no Phaser, React or DOM.
 */
import { toLetter, type Letter } from './letters';

/**
 * The parts of a keydown the game looks at, as plain values. The field names
 * match `KeyboardEvent`, so the scene can pass the event itself.
 */
export interface KeyPress {
  /** The character or key name the layout produces, as `KeyboardEvent.key`. */
  readonly key: string;
  /** True when the key is held down and the browser repeats it. */
  readonly repeat: boolean;
  readonly ctrlKey: boolean;
  /** Cmd on a Mac, the Windows key elsewhere. */
  readonly metaKey: boolean;
  /** Alt, or Option on a Mac. */
  readonly altKey: boolean;
}

/** What a key press means to the game. */
export type KeyCommand =
  | { readonly kind: 'letter'; readonly letter: Letter }
  | { readonly kind: 'space' }
  | { readonly kind: 'escape' }
  | { readonly kind: 'ignore' };

const IGNORE = { kind: 'ignore' } as const;
const SPACE = { kind: 'space' } as const;
const ESCAPE = { kind: 'escape' } as const;

/**
 * Normalizes a keydown. Ignored: a repeat from a held key, anything pressed
 * with Ctrl, Cmd or Alt, the accent key on its own (`Dead`), and every key
 * that isn't a letter, Space or Esc (Shift, Tab, digits, punctuation…).
 *
 * A letter comes back uppercase whatever Shift or Caps Lock did, with accents
 * dropped (á gives A), and ñ gives Ñ. Whether it's in the active set is up to
 * `matchLetter()`.
 */
export function normalizeKey(press: KeyPress): KeyCommand {
  if (press.repeat || press.ctrlKey || press.metaKey || press.altKey) {
    return IGNORE;
  }
  switch (press.key) {
    case ' ':
      return SPACE;
    case 'Escape':
      return ESCAPE;
  }
  // Key names such as Shift, Dead and ArrowUp are words; a typed character is
  // one character once composed, even an accented one.
  const composed = press.key.normalize('NFC');
  if ([...composed].length !== 1) {
    return IGNORE;
  }
  const letter = toLetter(composed);
  return letter === null ? IGNORE : { kind: 'letter', letter };
}

/** Whether a typed letter clears a letter on screen. */
export type KeyMatch = 'hit' | 'wrongKey';

/**
 * A letter is a hit when it's in the active set and on screen now. Any other
 * letter is a wrong key: one outside the set, or one in it that isn't falling.
 *
 * @param activeSet the letters this game uses
 * @param onScreen the letters falling now
 */
export function matchLetter(letter: Letter, activeSet: readonly string[], onScreen: readonly string[]): KeyMatch {
  return activeSet.includes(letter) && onScreen.includes(letter) ? 'hit' : 'wrongKey';
}
