/**
 * Every tuning number in the game lives here (SPEC: Modes, Mechanics).
 * `config.test.ts` checks the Modes table and level-up steps against SPEC.md,
 * so change both together.
 */

export type Mode = 'relaxed' | 'challenge';

export interface ModeConfig {
  /** Seconds for a letter to fall the full play area at level 1. */
  readonly fallSeconds: number;
  /** Seconds between new letters at level 1. */
  readonly spawnGapSeconds: number;
  /** Most letters allowed on screen at level 1. */
  readonly startingMaxLetters: number;
  /** Highest level, or null for no limit beyond the level-up caps. */
  readonly maxLevel: number | null;
  /** Misses in a row that drop the level by one, or null if it never drops. */
  readonly stepDownAfterMisses: number | null;
  /** Lives at the start, or null if the game never ends. */
  readonly lives: number | null;
}

/** The Modes table in SPEC.md. */
export const MODES: Readonly<Record<Mode, ModeConfig>> = {
  relaxed: {
    fallSeconds: 10,
    spawnGapSeconds: 2.5,
    startingMaxLetters: 1,
    maxLevel: 3,
    stepDownAfterMisses: 3,
    lives: null,
  },
  challenge: {
    fallSeconds: 6,
    spawnGapSeconds: 1.8,
    startingMaxLetters: 2,
    maxLevel: null,
    stepDownAfterMisses: null,
    lives: 5,
  },
};

/**
 * What each level-up changes, and how far it can go (SPEC: Mechanics, Leveling up).
 * Every step applies once per level and stops at its cap.
 */
export const LEVEL_UP = {
  /** Hits needed for each level-up. */
  hitsPerLevel: 10,
  fallSpeed: {
    /** Fall speed is multiplied by this each level (about 10% faster). */
    multiplier: 1.1,
    /**
     * Cap: a letter never takes less than this many seconds to fall.
     * Not in the spec; tunable.
     */
    shortestFallSeconds: 3,
  },
  spawnGap: {
    /** Time between new letters is multiplied by this each level (about 10% shorter). */
    multiplier: 0.9,
    /**
     * Cap: never less than this many seconds between new letters.
     * Not in the spec; tunable.
     */
    shortestSeconds: 0.8,
  },
  lettersOnScreen: {
    /** Letters added to the most allowed on screen each level. */
    step: 1,
    /**
     * Cap: never more than this many letters on screen.
     * Not in the spec; tunable.
     */
    most: 6,
  },
} as const;

/** How each letter's fall varies around its level's speed (SPEC: Mechanics, Falling). */
export const FALLING = {
  /**
   * Each letter falls at the level's speed times a random factor in
   * [1 - this, 1 + this), so letters don't move in lockstep. Still never faster
   * than `LEVEL_UP.fallSpeed.shortestFallSeconds` allows.
   * Not in the spec; tunable.
   */
  speedVariation: 0.15,
} as const;

/** The play scene's clock (SPEC: Built for AI agents, Repeatable games; Mechanics, Pausing). */
export const CLOCK = {
  /** Game logic advances in fixed steps of this many seconds, whatever the frame rate. */
  stepSeconds: 1 / 60,
  /**
   * The most time one frame may add. A longer frame (a slow device, or the
   * first frame after the tab comes back) is cut to this, so letters never
   * jump or pour in at once.
   */
  longestFrameSeconds: 0.25,
} as const;

/** How big a letter is on screen (SPEC: Mechanics, Screen size). Not in the spec; tunable. */
export const LETTER_SIZE = {
  /** Font size as a fraction of the play area's shorter side. */
  ofShorterSide: 0.12,
  /** A letter's width, spacing included, as a multiple of its font size. Wide enough for W and M. */
  widthPerFontSize: 1.1,
} as const;

/**
 * Run settings from the page's URL (SPEC: Built for AI agents, Repeatable
 * games). `?seed=` and `?speed=` replace the defaults, so any run can be
 * replayed exactly.
 */
export const RUN = {
  /**
   * The seed a game uses when the URL has no `?seed=`. Each game is the same
   * sequence for the same key presses at the same times.
   */
  defaultSeed: 20261220,
  /** How fast the scene's clock runs against real time, without `?speed=`. */
  defaultSpeed: 1,
  /** `?speed=` is kept between these. Not in the spec; tunable. */
  slowestSpeed: 0.1,
  fastestSpeed: 50,
} as const;

/** The `?debug=1` hook (SPEC: Built for AI agents, Debug hook and Event log). */
export const DEBUG = {
  /** Bus events the hook keeps for `events(n)`; older ones are dropped. */
  eventsKept: 500,
  /** How many events `events()` returns when no count is given. */
  defaultEventCount: 20,
} as const;
