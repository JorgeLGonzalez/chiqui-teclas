/**
 * The letter keys of the keyboard the hint draws (SPEC: Mechanics, Keyboard
 * hint). Pure: no Phaser, React or DOM. Only the letter keys: the hint is for
 * finding a letter, so digits and punctuation would only be clutter.
 */
import type { Letter } from './letters';

export interface KeyRow {
  readonly keys: readonly Letter[];
  /** How far the row starts to the right of the top row, in key widths, as on a real keyboard. */
  readonly offset: number;
}

const TOP: readonly Letter[] = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const HOME: readonly Letter[] = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const BOTTOM: readonly Letter[] = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

/**
 * QWERTY's letter rows. With `hasEnye` (the "Keyboard has Ñ" toggle), the
 * Spanish layout: Ñ right after L, where a Spanish keyboard has it.
 */
export function keyboardRows(hasEnye: boolean): readonly KeyRow[] {
  return [
    { keys: TOP, offset: 0 },
    { keys: hasEnye ? [...HOME, 'Ñ'] : HOME, offset: 0.25 },
    { keys: BOTTOM, offset: 0.75 },
  ];
}

/** The widest row's width, in key widths, offset included. */
export function keyboardWidth(rows: readonly KeyRow[]): number {
  return Math.max(...rows.map((row) => row.offset + row.keys.length));
}
