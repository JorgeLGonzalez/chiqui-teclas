/**
 * Where things go on a screen of a given size (SPEC: Mechanics, Screen size).
 * Pure: no Phaser, React or DOM. Sizes are in any one unit (the scene uses
 * device pixels, React CSS pixels); the results come back in the same unit.
 */
import { KEYBOARD_HINT_SPACE, LETTER_SIZE } from '../config';

export interface PlayLayout {
  /** The play area's height, from the top of the screen to the top of the keyboard hint. */
  readonly playHeight: number;
  /** The height kept for the keyboard hint at the bottom; 0 when the hint is off. */
  readonly hintHeight: number;
  /** The keyboard hint's width, centered in the screen; 0 when the hint is off. */
  readonly hintWidth: number;
  /** The letters' font size, which follows the screen's shorter side. */
  readonly fontSize: number;
  /** One letter's width, spacing included, as a fraction of the screen's width, in (0, 1]. */
  readonly letterWidth: number;
}

/**
 * Lays out a screen `width` wide and `height` tall. With the keyboard hint
 * on, its space is as wide as `KEYBOARD_HINT_SPACE` allows, keeps its aspect,
 * and is never more than its share of the height; the play area is the rest.
 */
export function playLayout(width: number, height: number, keyboardHint: boolean): PlayLayout {
  if (!(width > 0 && height > 0)) {
    throw new RangeError(`playLayout() needs a positive size, got ${width} by ${height}`);
  }
  const hintHeight = keyboardHint
    ? Math.min(
        (width * KEYBOARD_HINT_SPACE.mostWidthShare) / KEYBOARD_HINT_SPACE.aspect,
        height * KEYBOARD_HINT_SPACE.mostHeightShare,
      )
    : 0;
  const fontSize = Math.min(width, height) * LETTER_SIZE.ofShorterSide;
  return {
    playHeight: height - hintHeight,
    hintHeight,
    hintWidth: hintHeight * KEYBOARD_HINT_SPACE.aspect,
    fontSize,
    letterWidth: Math.min((fontSize * LETTER_SIZE.widthPerFontSize) / width, 1),
  };
}
