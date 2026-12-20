/**
 * One game, from the first letter to game over (SPEC: Mechanics). It spawns
 * letters, moves them, matches typed letters and keeps score, and reports
 * what happened as events. The play scene owns a `Round`, steps it on a fixed
 * clock and draws its letters; nothing here changes every frame in Redux.
 *
 * Pure: no Phaser, React or DOM. All randomness comes from the `Random`
 * passed in, so the same seed and the same key presses at the same steps
 * replay the same game.
 */
import type { Mode } from '../config';
import { difficulty, letterFallSpeed } from './difficulty';
import { matchLetter } from './input';
import type { Letter } from './letters';
import type { Random } from './random';
import { scoreHit, scoreMiss, startProgress, type Progress } from './scoring';
import { nextLetter, pickSpot } from './spawning';

/**
 * A letter on screen. Positions are fractions of the play area, so a resize
 * redraws everything in place: `x` is the center across the width, and `y`
 * is the center down the height, from 0 (just spawned, at the top) to 1
 * (the bottom, a miss).
 */
export interface FallingLetter {
  /** Unique within a round, in spawn order. */
  readonly id: number;
  readonly letter: Letter;
  readonly x: number;
  readonly y: number;
  /** Play-area heights per second. */
  readonly speed: number;
}

/** What a step or a key press did, in order. */
export type RoundEvent =
  | { readonly type: 'spawned'; readonly letter: FallingLetter }
  | { readonly type: 'hit'; readonly letter: FallingLetter; readonly score: number }
  | {
      readonly type: 'miss';
      readonly letter: FallingLetter;
      /** Lives left, or null in a mode without lives. */
      readonly lives: number | null;
      /** The level after the miss; Relajado can step down. */
      readonly level: number;
    }
  | { readonly type: 'wrongKey'; readonly key: Letter }
  | { readonly type: 'levelUp'; readonly level: number }
  | { readonly type: 'gameOver'; readonly mode: Mode; readonly score: number }
  /** The lowest letter on screen changed, or there is none (null). */
  | { readonly type: 'targetChanged'; readonly letter: Letter | null };

export class Round {
  readonly mode: Mode;
  readonly activeSet: readonly Letter[];
  readonly #random: Random;
  #progress: Progress;
  #letters: FallingLetter[] = [];
  #nextId = 1;
  /** Seconds since the last spawn. Starts high, so the first letter comes at once. */
  #sinceSpawn = Number.POSITIVE_INFINITY;
  #target: Letter | null = null;

  /** @param activeSet the letters this game uses; must not be empty */
  constructor(random: Random, mode: Mode, activeSet: readonly Letter[]) {
    if (activeSet.length === 0) {
      throw new RangeError('A round needs a non-empty letter set');
    }
    this.#random = random;
    this.mode = mode;
    this.activeSet = activeSet;
    this.#progress = startProgress(mode);
  }

  /** The letters on screen, in spawn order. */
  get letters(): readonly FallingLetter[] {
    return this.#letters;
  }

  get progress(): Progress {
    return this.#progress;
  }

  get over(): boolean {
    return this.#progress.over;
  }

  /**
   * Advances the round by `seconds`: letters fall, those that reach the
   * bottom are misses, and a new letter spawns when the level allows one.
   * Does nothing once the round is over.
   *
   * @param letterWidth one letter's width, spacing included, as a fraction
   *   of the play area's width, in (0, 1]
   */
  step(seconds: number, letterWidth: number): RoundEvent[] {
    if (this.over) {
      return [];
    }
    const events: RoundEvent[] = [];
    this.#letters = this.#letters.map((letter) => ({ ...letter, y: letter.y + letter.speed * seconds }));

    for (const letter of this.#letters.filter((l) => l.y >= 1)) {
      this.#remove(letter.id);
      const result = scoreMiss(this.#progress);
      this.#progress = result.progress;
      events.push({ type: 'miss', letter, lives: result.progress.lives, level: result.progress.level });
      if (result.gameOver) {
        this.#letters = [];
        events.push({ type: 'gameOver', mode: this.mode, score: this.#progress.score });
        this.#checkTarget(events);
        return events;
      }
    }

    this.#sinceSpawn += seconds;
    this.#spawn(letterWidth, events);
    this.#checkTarget(events);
    return events;
  }

  /** A typed letter: a hit if it's falling now, otherwise a wrong key. Nothing once the round is over. */
  type(key: Letter): RoundEvent[] {
    if (this.over) {
      return [];
    }
    const onScreen = this.#letters.map((l) => l.letter);
    const letter = this.#letters.find((l) => l.letter === key);
    if (matchLetter(key, this.activeSet, onScreen) === 'wrongKey' || letter === undefined) {
      return [{ type: 'wrongKey', key }];
    }
    this.#remove(letter.id);
    const result = scoreHit(this.#progress);
    this.#progress = result.progress;
    const events: RoundEvent[] = [{ type: 'hit', letter, score: this.#progress.score }];
    if (result.leveledUp) {
      events.push({ type: 'levelUp', level: this.#progress.level });
    }
    this.#checkTarget(events);
    return events;
  }

  #remove(id: number): void {
    this.#letters = this.#letters.filter((l) => l.id !== id);
  }

  #spawn(letterWidth: number, events: RoundEvent[]): void {
    const level = difficulty(this.mode, this.#progress.level);
    if (this.#sinceSpawn < level.spawnGapSeconds || this.#letters.length >= level.maxLetters) {
      return;
    }
    const letter = nextLetter(
      this.#random,
      this.activeSet,
      this.#letters.map((l) => l.letter),
    );
    if (letter.kind === 'wait') {
      return;
    }
    const spot = pickSpot(
      this.#random,
      this.#letters.map((l) => l.x),
      letterWidth,
    );
    if (spot.kind === 'wait') {
      return;
    }
    const spawned: FallingLetter = {
      id: this.#nextId++,
      letter: letter.value,
      x: spot.value,
      y: 0,
      speed: letterFallSpeed(this.#random, level.fallSpeed),
    };
    this.#letters.push(spawned);
    this.#sinceSpawn = 0;
    events.push({ type: 'spawned', letter: spawned });
  }

  /** Emits `targetChanged` when the lowest letter on screen is a different letter. */
  #checkTarget(events: RoundEvent[]): void {
    let lowest: FallingLetter | undefined;
    for (const letter of this.#letters) {
      if (lowest === undefined || letter.y > lowest.y) {
        lowest = letter;
      }
    }
    const target = lowest?.letter ?? null;
    if (target !== this.#target) {
      this.#target = target;
      events.push({ type: 'targetChanged', letter: target });
    }
  }
}
