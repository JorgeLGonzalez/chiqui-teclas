/**
 * Where things go on a screen of a given size (SPEC: Mechanics, Screen size;
 * Input, Tap mode). Pure: no Phaser, React or DOM. Sizes are in any one unit
 * (the scene uses device pixels, React CSS pixels); the results come back in
 * the same unit.
 */
import { KEYBOARD_HINT_KEYS, KEYBOARD_HINT_SPACE, LETTER_SIZE, TAP_KEYBOARD, WEATHER, type HintKeys } from '../config';
import type { KeyboardHintSetting } from './hint';
import { gardenLayout } from './garden';
import { keyboardRows, keyboardWidth, type KeyRow } from './keyboard';
import { sunPlace } from './weather';

/**
 * What sits at the bottom of the screen: nothing, the keyboard hint, or the
 * hint grown into the keyboard the child taps (tap mode).
 */
export type KeyboardKind = 'none' | 'hint' | 'tap';

/** The keyboard a game shows: tap mode shows it even when Setup turned the hint off. */
export function keyboardKind(
  keyboardHint: KeyboardHintSetting,
  tapMode: boolean,
  startKeys: HintKeys = 'all',
): KeyboardKind {
  if (tapMode) return 'tap';
  if (keyboardHint === 'off') return 'none';
  // A game that starts at a level with no hint keeps no space for it; one that
  // gets there by leveling up keeps the space, and the keys fade out.
  return keyboardHint === 'on' && startKeys === 'none' ? 'none' : 'hint';
}

export interface PlayLayout {
  /** The play area's height, from the top of the screen to the top of the keyboard. */
  readonly playHeight: number;
  /**
   * How far a letter's center falls, from the top of the screen (y 0) to
   * where it lands on the garden's grass (y 1): a letter is drawn at
   * `y * fallHeight`.
   */
  readonly fallHeight: number;
  /** The height kept for the keyboard at the bottom; 0 with none. */
  readonly hintHeight: number;
  /** The keyboard's width, centered in the screen; 0 with none. */
  readonly hintWidth: number;
  /** The letters' font size, which follows the screen's shorter side. */
  readonly fontSize: number;
  /** One letter's width, spacing included, as a fraction of the screen's width, in (0, 1]. */
  readonly letterWidth: number;
}

/** The keyboard's rows, plus the margin around them. */
const ROWS_WITH_MARGIN = keyboardRows(false).length + KEYBOARD_HINT_KEYS.margin;

/**
 * Lays out a screen `width` wide and `height` tall, with `keyboard` at the
 * bottom. `cssPixel` is one CSS pixel in the unit used (the device's pixel
 * ratio for device pixels), for tap mode's floor of 56 CSS px a key.
 *
 * - The hint is as wide as `KEYBOARD_HINT_SPACE` allows, keeps its aspect,
 *   and is never more than its share of the height.
 * - The tap keyboard is as wide as the screen allows. It is as tall as square
 *   keys make it, up to its share of the height, but never so short that a
 *   key is under 56 CSS px tall (unless that would take most of the screen).
 *
 * The play area is the rest of the height.
 */
export function playLayout(width: number, height: number, keyboard: KeyboardKind, cssPixel = 1): PlayLayout {
  if (!(width > 0 && height > 0)) {
    throw new RangeError(`playLayout() needs a positive size, got ${width} by ${height}`);
  }
  if (!(cssPixel > 0)) {
    throw new RangeError(`playLayout() needs a positive CSS pixel size, got ${cssPixel}`);
  }
  const { hintWidth, hintHeight } = keyboardSpace(width, height, keyboard, cssPixel);
  const fontSize = Math.min(width, height) * LETTER_SIZE.ofShorterSide;
  const playHeight = height - hintHeight;
  return {
    playHeight,
    fallHeight: landing(width, height, playHeight, fontSize),
    hintHeight,
    hintWidth,
    fontSize,
    letterWidth: Math.min((fontSize * LETTER_SIZE.widthPerFontSize) / width, 1),
  };
}

/**
 * Where a letter's center lands: just above the grass, so the letter stands
 * on it (SPEC: Mechanics, Falling). Never above the middle of the play area,
 * on a screen too short for that.
 */
function landing(width: number, height: number, playHeight: number, fontSize: number): number {
  if (!(playHeight > 0)) return playHeight;
  const grassTop = playHeight - gardenLayout(width, height, playHeight).grass;
  return Math.max(playHeight / 2, grassTop - fontSize * LETTER_SIZE.landsAboveGrassOfFontSize);
}

function keyboardSpace(width: number, height: number, keyboard: KeyboardKind, cssPixel: number) {
  switch (keyboard) {
    case 'none':
      return { hintWidth: 0, hintHeight: 0 };
    case 'hint': {
      const hintHeight = Math.min(
        (width * KEYBOARD_HINT_SPACE.mostWidthShare) / KEYBOARD_HINT_SPACE.aspect,
        height * KEYBOARD_HINT_SPACE.mostHeightShare,
      );
      return { hintWidth: hintHeight * KEYBOARD_HINT_SPACE.aspect, hintHeight };
    }
    case 'tap': {
      const hintWidth = width * TAP_KEYBOARD.widthShare;
      const square = Math.min(hintWidth / KEYBOARD_HINT_SPACE.aspect, height * TAP_KEYBOARD.mostHeightShare);
      const floor = ((TAP_KEYBOARD.minKeyHeightCss * cssPixel) / (1 - KEYBOARD_HINT_KEYS.gapShare)) * ROWS_WITH_MARGIN;
      const hintHeight = Math.min(Math.max(square, floor), height * TAP_KEYBOARD.hardestHeightShare);
      return { hintWidth, hintHeight };
    }
  }
}

/** The keys' size and spacing in a keyboard's space. */
export interface KeySizes {
  readonly keyWidth: number;
  readonly keyHeight: number;
  /** The gap between keys in a row. */
  readonly gapX: number;
  /** The gap between rows. */
  readonly gapY: number;
  /** One key plus its gap, across: a row's stagger is in these. */
  readonly pitchX: number;
}

/**
 * Sizes the keys of `rows` in a keyboard `hintWidth` by `hintHeight`. The
 * hint's keys are square, as big as the space allows. The tap keyboard's keys
 * fill its space, so they are as wide as the screen allows and as tall as
 * `playLayout()` made the space for them.
 */
export function keySizes(
  hintWidth: number,
  hintHeight: number,
  rows: readonly KeyRow[],
  keyboard: Exclude<KeyboardKind, 'none'>,
): KeySizes {
  const { margin, gapShare } = KEYBOARD_HINT_KEYS;
  let pitchX = hintWidth / (keyboardWidth(rows) + margin);
  let pitchY = hintHeight / (rows.length + margin);
  if (keyboard === 'hint') {
    pitchX = pitchY = Math.min(pitchX, pitchY);
  }
  const keyWidth = pitchX * (1 - gapShare);
  const keyHeight = pitchY * (1 - gapShare);
  return { keyWidth, keyHeight, gapX: pitchX - keyWidth, gapY: pitchY - keyHeight, pitchX };
}

/** A band across the screen, from `top` down to `bottom`. */
export interface Band {
  readonly top: number;
  readonly bottom: number;
}

/**
 * Where the cheer's banner goes (SPEC: Rewards, Cheer every 10 hits): the
 * play area below the sun's glow, so the banner, centered in it, never covers
 * the sun or tap mode's pause button above it. On a screen so short that the
 * glow reaches past the play area's middle, the band starts at the middle.
 */
export function cheerBand(width: number, height: number, keyboard: KeyboardKind): Band {
  const { playHeight } = playLayout(width, height, keyboard);
  const sun = sunPlace(width, height);
  const glowBottom = sun.y + sun.radius * WEATHER.sun.glowScale;
  return { top: Math.min(glowBottom, playHeight / 2), bottom: playHeight };
}

/** A box on the screen, from its top-left corner. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where the HUD goes when there's a keyboard (SPEC: Screens, Play): in the
 * keyboard's bottom row, which is shorter than the rows above it. The score
 * (and the progress bar) fill the space right of its last key (M), and the
 * level the space left of its first (Z), one key tall. Both are inside the
 * keyboard's space, below the play area, so letters never fall behind them
 * and they cover no key.
 */
export function hudSpots(
  width: number,
  height: number,
  keyboard: Exclude<KeyboardKind, 'none'>,
  rows: readonly KeyRow[],
): { readonly score: Rect; readonly level: Rect } {
  const { hintWidth, hintHeight } = playLayout(width, height, keyboard);
  const { keyHeight, gapX, gapY, pitchX } = keySizes(hintWidth, hintHeight, rows, keyboard);
  const bottom = rows.at(-1);
  if (bottom === undefined) throw new RangeError('hudSpots() needs at least one row');
  const pitchY = keyHeight + gapY;
  const keysWidth = keyboardWidth(rows) * pitchX - gapX;
  const keysHeight = rows.length * pitchY - gapY;
  // The keys are centered in the keyboard's space, which is centered along the bottom.
  const keysLeft = (width - hintWidth) / 2 + (hintWidth - keysWidth) / 2;
  const keysTop = height - hintHeight + (hintHeight - keysHeight) / 2;
  const top = keysTop + (rows.length - 1) * pitchY;
  const lastKeyEnd = keysLeft + (bottom.offset + bottom.keys.length) * pitchX - gapX;
  return {
    score: { left: lastKeyEnd + gapX, top, width: keysLeft + keysWidth - lastKeyEnd - gapX, height: keyHeight },
    level: { left: keysLeft, top, width: Math.max(0, bottom.offset * pitchX - gapX), height: keyHeight },
  };
}
