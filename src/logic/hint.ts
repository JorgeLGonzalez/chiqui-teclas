/**
 * How much the keyboard hint helps (SPEC: Mechanics, Keyboard hint): when
 * the lowest letter's key lights, how much of the keyboard shows, and the
 * safety net that brings the help back after misses in a row.
 * Pure: no Phaser, React or DOM.
 */
import { HINT, type HintKeys } from '../config';
import type { Difficulty } from './difficulty';

/** Setup's keyboard hint setting: off; on, fading with the level (the default); or always lit. */
export type KeyboardHintSetting = 'off' | 'on' | 'always';

/** The safety net's count of hits and misses in a row, and whether it's helping. */
export interface HintHelp {
  /** Every key shows and the lowest letter's lights at once, whatever the level. */
  readonly helping: boolean;
  readonly missesInRow: number;
  /** Hits in a row while helping; the help ends at `HINT.helpUntilHits`. */
  readonly hitsInRow: number;
}

export const NO_HELP: HintHelp = { helping: false, missesInRow: 0, hitsInRow: 0 };

/** A letter reached the bottom: `HINT.helpAfterMisses` in a row bring the help back. */
export function helpAfterMiss(help: HintHelp): HintHelp {
  const missesInRow = help.missesInRow + 1;
  return { helping: help.helping || missesInRow >= HINT.helpAfterMisses, missesInRow, hitsInRow: 0 };
}

/** A hit ends a run of misses; `HINT.helpUntilHits` in a row end the help. */
export function helpAfterHit(help: HintHelp): HintHelp {
  if (!help.helping) {
    return NO_HELP;
  }
  const hitsInRow = help.hitsInRow + 1;
  return hitsInRow >= HINT.helpUntilHits ? NO_HELP : { helping: true, missesInRow: 0, hitsInRow };
}

/**
 * Where the lowest letter's key lights, as a fraction of its fall (0 is at
 * once), or null for not at all.
 *
 * @param fades false for Setup's "Always lit", which lights it at once at every level
 */
export function lightLine(level: Pick<Difficulty, 'hintLight'>, help: HintHelp, fades: boolean): number | null {
  return !fades || help.helping ? 0 : level.hintLight;
}

/** Whether the key of a letter that has fallen to `y` (0 at the top, 1 at the bottom) is lit. */
export function isLit(y: number, line: number | null): boolean {
  return line !== null && y >= line;
}

/**
 * How much of the keyboard hint shows.
 *
 * @param tap tap mode, where she plays on the keys, so all of them always show
 * @param fades false for Setup's "Always lit"
 * @param helping the safety net is on
 */
export function keysShown(level: Pick<Difficulty, 'hintKeys'>, tap: boolean, fades: boolean, helping: boolean): HintKeys {
  return tap || !fades || helping ? 'all' : level.hintKeys;
}
