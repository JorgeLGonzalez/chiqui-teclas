/**
 * Score, lives and level as the game goes (SPEC: Mechanics, Hit, Miss and
 * Leveling up; Modes). Pure: each function returns a new state.
 *
 * A wrong key has no penalty, so it has no function here.
 */
import { LEVEL_UP, MODES, type Mode } from '../config';

export interface Progress {
  readonly mode: Mode;
  readonly score: number;
  readonly level: number;
  /** Lives left, or null in a mode without lives. */
  readonly lives: number | null;
  /** Hits since the level last changed; a level-up comes at `LEVEL_UP.hitsPerLevel`. */
  readonly hitsTowardLevel: number;
  /** Misses since the last hit, or since the level last stepped down. */
  readonly missStreak: number;
  /** True once the game has ended; hits and misses then change nothing. */
  readonly over: boolean;
}

export interface HitResult {
  readonly progress: Progress;
  readonly leveledUp: boolean;
  /** What the hit scored: its level, before any level-up it brings. 0 once the game is over. */
  readonly points: number;
}

/** What floats up from a caught letter: "+1", "+3". The same in both languages. */
export function pointsText(points: number): string {
  return `+${points}`;
}

/** What a hit at `level` scores: the level, so +1 at level 1, +3 at level 3 (SPEC: Mechanics, Hit). */
export function pointsForHit(level: number): number {
  return level;
}

export interface MissResult {
  readonly progress: Progress;
  readonly leveledDown: boolean;
  /** True if this miss ended the game. */
  readonly gameOver: boolean;
}

/**
 * The state at the start of a game.
 *
 * @param level the level it starts at (`startingLevel()`); 1 by default
 */
export function startProgress(mode: Mode, level = 1): Progress {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`startProgress() needs a whole level of 1 or more, got ${level}`);
  }
  return {
    mode,
    score: 0,
    level,
    lives: MODES[mode].lives,
    hitsTowardLevel: 0,
    missStreak: 0,
    over: false,
  };
}

/**
 * A correct key: points for the level it's at (`pointsForHit`), and the miss streak starts over. Every
 * `LEVEL_UP.hitsPerLevel` hits since the level last changed, the level goes up.
 * There's no top level: past the end of a mode's level table the level keeps
 * counting, and the difficulty stays at the table's last row.
 */
export function scoreHit(progress: Progress): HitResult {
  if (progress.over) {
    return { progress, leveledUp: false, points: 0 };
  }
  const points = pointsForHit(progress.level);
  const hitsTowardLevel = progress.hitsTowardLevel + 1;
  const leveledUp = hitsTowardLevel >= LEVEL_UP.hitsPerLevel;
  return {
    progress: {
      ...progress,
      score: progress.score + points,
      level: leveledUp ? progress.level + 1 : progress.level,
      hitsTowardLevel: leveledUp ? 0 : hitsTowardLevel,
      missStreak: 0,
    },
    leveledUp,
    points,
  };
}

/**
 * A letter reached the bottom. In a mode with lives, it costs one, and the
 * game ends at 0. In a mode that steps down, enough misses in a row drop the
 * level by one (never below 1) and the streak starts over.
 */
export function scoreMiss(progress: Progress): MissResult {
  if (progress.over) {
    return { progress, leveledDown: false, gameOver: false };
  }
  const { stepDownAfterMisses } = MODES[progress.mode];
  const lives = progress.lives === null ? null : Math.max(progress.lives - 1, 0);
  const gameOver = lives === 0;

  let missStreak = progress.missStreak + 1;
  let level = progress.level;
  let hitsTowardLevel = progress.hitsTowardLevel;
  if (stepDownAfterMisses !== null && missStreak >= stepDownAfterMisses) {
    missStreak = 0;
    if (level > 1) {
      level -= 1;
      hitsTowardLevel = 0;
    }
  }

  return {
    progress: { ...progress, lives, level, hitsTowardLevel, missStreak, over: gameOver },
    leveledDown: level < progress.level,
    gameOver,
  };
}
