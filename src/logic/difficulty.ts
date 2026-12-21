/**
 * How hard each level is, how fast each letter falls, and which level a game
 * starts at (SPEC: Mechanics, Falling and Leveling up; Modes).
 * Pure: no Phaser, React or DOM. All randomness comes from the `Random` passed in.
 */
import { FALLING, LEVEL_UP, LEVELS, type HintKeys, type Mode } from '../config';
import type { Random } from './random';

export interface Difficulty {
  /** The level's base fall speed, in screen heights per second. */
  readonly fallSpeed: number;
  /** Seconds between new letters. */
  readonly spawnGapSeconds: number;
  /** Most letters allowed on screen at once. */
  readonly maxLetters: number;
  /** How much each letter's speed varies around the base (`LevelConfig.speedSpread`). */
  readonly speedSpread: number;
  /** When the hint lights the lowest letter's key, as a fraction of its fall, or null for never (`LevelConfig.hintLight`). */
  readonly hintLight: number | null;
  /** How much of the hint a physical keyboard shows (`LevelConfig.hintKeys`). */
  readonly hintKeys: HintKeys;
}

/** The fastest any letter may fall, in screen heights per second. */
const FASTEST_FALL_SPEED = 1 / FALLING.shortestFallSeconds;

function checkLevel(level: number, caller: string): void {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`${caller} needs a whole level of 1 or more, got ${level}`);
  }
}

/**
 * The difficulty of a level in a mode: its row of the mode's level table, or
 * the last row past the end of the table.
 *
 * @param level a whole number from 1 up
 */
export function difficulty(mode: Mode, level: number): Difficulty {
  checkLevel(level, 'difficulty()');
  const table = LEVELS[mode];
  const row = table[Math.min(level, table.length) - 1];
  if (row === undefined) {
    throw new RangeError(`${mode} mode has an empty level table`);
  }
  return {
    fallSpeed: Math.min(1 / row.fallSeconds, FASTEST_FALL_SPEED),
    spawnGapSeconds: row.spawnGapSeconds,
    maxLetters: row.maxLetters,
    speedSpread: row.speedSpread,
    hintLight: row.hintLight,
    hintKeys: row.hintKeys,
  };
}

/**
 * One letter's fall speed, in screen heights per second: the level's base
 * speed plus or minus a random amount (up to its speed spread),
 * never faster than the fall-speed cap allows.
 */
export function letterFallSpeed(random: Random, level: Pick<Difficulty, 'fallSpeed' | 'speedSpread'>): number {
  const { fallSpeed, speedSpread } = level;
  if (!(fallSpeed > 0)) {
    throw new RangeError(`letterFallSpeed() needs a positive base speed, got ${fallSpeed}`);
  }
  if (!(speedSpread >= 0 && speedSpread < 1)) {
    throw new RangeError(`letterFallSpeed() needs a speed spread from 0 up to 1, got ${speedSpread}`);
  }
  const factor = random.float(1 - speedSpread, 1 + speedSpread);
  return Math.min(fallSpeed * factor, FASTEST_FALL_SPEED);
}

/**
 * The level a game starts at: `LEVEL_UP.startBelowBest` below the highest
 * level reached in its mode on this device, and never below 1.
 *
 * @param best the highest level reached so far; 1 before any level-up
 */
export function startingLevel(best: number): number {
  checkLevel(best, 'startingLevel()');
  return Math.max(best - LEVEL_UP.startBelowBest, 1);
}
