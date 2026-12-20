/**
 * How hard each level is, and how fast each letter falls
 * (SPEC: Mechanics, Falling and Leveling up; Modes).
 * Pure: no Phaser, React or DOM. All randomness comes from the `Random` passed in.
 */
import { FALLING, LEVEL_UP, MODES, type Mode } from '../config';
import type { Random } from './random';

export interface Difficulty {
  /** The level's base fall speed, in screen heights per second. */
  readonly fallSpeed: number;
  /** Seconds between new letters. */
  readonly spawnGapSeconds: number;
  /** Most letters allowed on screen at once. */
  readonly maxLetters: number;
}

/** The fastest any letter may fall, in screen heights per second. */
const FASTEST_FALL_SPEED = 1 / LEVEL_UP.fallSpeed.shortestFallSeconds;

/**
 * The difficulty of a level in a mode. Level 1 uses the Modes table; each
 * level after it applies every level-up step once, and each stops at its cap.
 *
 * @param level a whole number from 1 up to the mode's highest level, if it has one
 */
export function difficulty(mode: Mode, level: number): Difficulty {
  const config = MODES[mode];
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`difficulty() needs a whole level of 1 or more, got ${level}`);
  }
  if (config.maxLevel !== null && level > config.maxLevel) {
    throw new RangeError(`${mode} mode stops at level ${config.maxLevel}, got ${level}`);
  }

  const levelUps = level - 1;
  return {
    fallSpeed: Math.min(LEVEL_UP.fallSpeed.multiplier ** levelUps / config.fallSeconds, FASTEST_FALL_SPEED),
    spawnGapSeconds: Math.max(
      config.spawnGapSeconds * LEVEL_UP.spawnGap.multiplier ** levelUps,
      LEVEL_UP.spawnGap.shortestSeconds,
    ),
    maxLetters: Math.min(
      config.startingMaxLetters + LEVEL_UP.lettersOnScreen.step * levelUps,
      LEVEL_UP.lettersOnScreen.most,
    ),
  };
}

/**
 * One letter's fall speed, in screen heights per second: the level's base
 * speed plus or minus a random amount (up to `FALLING.speedVariation` of it),
 * never faster than the fall-speed cap allows.
 *
 * @param baseSpeed the level's `Difficulty.fallSpeed`
 */
export function letterFallSpeed(random: Random, baseSpeed: number): number {
  if (!(baseSpeed > 0)) {
    throw new RangeError(`letterFallSpeed() needs a positive base speed, got ${baseSpeed}`);
  }
  const factor = random.float(1 - FALLING.speedVariation, 1 + FALLING.speedVariation);
  return Math.min(baseSpeed * factor, FASTEST_FALL_SPEED);
}
