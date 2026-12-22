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
import type { LevelUpShow } from './levelUpShows';
import { cheerShow, type CheerShow } from './cheerShows';
import { IDLE, LEVEL_UP, LOOK, type Mode } from '../config';
import { difficulty, letterFallSpeed } from './difficulty';
import { helpAfterHit, helpAfterMiss, isLit, lightLine, NO_HELP, type HintHelp } from './hint';
import { letterMissed, nobodyPlaying, seen, type Idle } from './idle';
import { matchLetter } from './input';
import type { Letter } from './letters';
import { calming, keyPressed, NOT_MASHING, timePassed, type Mashing } from './mashing';
import type { Random } from './random';
import {
  isCheerHit,
  rewardAfterHit,
  rewardAtLevelUp,
  startRewards,
  type CheerPhrase,
  type FancyEffect,
  type Rewards,
} from './rewards';
import { scoreHit, scoreMiss, startProgress, type Progress } from './scoring';
import { nextLetter, pickColor, pickSpot } from './spawning';
import { sameView, startWeather, weatherAfterHit, weatherAfterMiss, type Weather, type WeatherView } from './weather';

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
  /** Its fill color, from `LOOK.letterColors`; no other letter on screen has it. */
  readonly color: LetterColor;
}

/** One of the letter colors in `LOOK.letterColors`. */
export type LetterColor = (typeof LOOK.letterColors)[number];

/** What a step or a key press did, in order. */
export type RoundEvent =
  | { readonly type: 'spawned'; readonly letter: FallingLetter }
  | {
      readonly type: 'hit';
      readonly letter: FallingLetter;
      readonly score: number;
      /** What this hit scored: its level (SPEC: Mechanics, Hit). The scene floats "+N". */
      readonly points: number;
      /** Hits toward the next level after this one; 0 on the hit that levels up (SPEC: Rewards, Progress bar). */
      readonly towardLevel: number;
      /** Its fancy effect, about 1 hit in 8 (SPEC: Rewards, Fancy hits), otherwise null. */
      readonly fancy: FancyEffect | null;
    }
  | {
      readonly type: 'miss';
      readonly letter: FallingLetter;
      /** Lives left, or null in a mode without lives. */
      readonly lives: number | null;
      /** The level after the miss; Relajado can step down. */
      readonly level: number;
    }
  | { readonly type: 'wrongKey'; readonly key: Letter }
  /**
   * The hit just before it went up a level. The celebration starts: the
   * letters hold, and keys do nothing, until `celebrationOver`. `show` is
   * what she sees meanwhile.
   */
  | { readonly type: 'levelUp'; readonly mode: Mode; readonly level: number; readonly show: LevelUpShow }
  /** The level-up's celebration is over: the letters fall again, and keys work. */
  | { readonly type: 'celebrationOver' }
  /**
   * The hit just before it was a cheer (SPEC: Rewards, Cheer every 10 hits):
   * its phrase, the game's hit count, and the letter caught, for the stars.
   * It comes after the hit, and after the hit's level-up if there was one.
   */
  | { readonly type: 'cheer'; readonly phrase: CheerPhrase; readonly hits: number; readonly show: CheerShow | null; readonly letter: FallingLetter }
  | { readonly type: 'gameOver'; readonly mode: Mode; readonly score: number }
  /**
   * Key mashing was noticed and a calm down started (SPEC: Mechanics, Key
   * mashing): keys do nothing until `calmOver`. The key that was noticed
   * as mashing did nothing either.
   */
  | { readonly type: 'calmDown' }
  /** The calm down is over: keys work again. Also just before a game over that comes during one. */
  | { readonly type: 'calmOver' }
  /**
   * Nobody is playing (SPEC: Mechanics, Nobody playing): no key or tap for a
   * while, or several letters in a row reached the bottom untouched (in Reto,
   * two, if the second would end the game). It is the step's last event; the
   * scene pauses the game. The round starts watching again from that moment.
   * In Reto the letters that fell while nobody was playing have given their
   * lives back by then, with a `weather` event for their clouds; `lives` is
   * the lives now (null without lives).
   */
  | { readonly type: 'idle'; readonly lives: number | null }
  /**
   * Reto: a run of hits blew a cloud away and gave its life back (SPEC:
   * Rewards, Weather). Right after that `weather`; `lives` is the lives now.
   */
  | { readonly type: 'healed'; readonly lives: number }
  /** The weather changed: a cloud came or went, or the rain started (SPEC: Rewards, Weather). */
  | ({ readonly type: 'weather' } & WeatherView)
  /**
   * The lowest letter on screen changed (with its color, for the keyboard
   * hint), or there is none; or its key lit up; or the hint's help came or went.
   */
  | ({ readonly type: 'targetChanged' } & Target);

/**
 * The lowest letter on screen and its color, or nulls when there is none,
 * for the keyboard hint (SPEC: Mechanics, Keyboard hint). `lit` is whether
 * its key lights now, which can come only once it has fallen far enough at
 * higher levels. `help` is the hint's safety net: every key shows and the
 * key lights at once.
 */
export type Target = (
  | { readonly letter: Letter; readonly color: string; readonly lit: boolean }
  | { readonly letter: null; readonly color: null; readonly lit: false }
) & { readonly help: boolean };

/** How a round starts, beyond its mode and letters. */
export interface RoundOptions {
  /** The level the game starts at (`startingLevel()`); 1 by default. */
  readonly startLevel?: number;
  /** Whether the keyboard hint's help fades with the level; false for Setup's "Always lit". True by default. */
  readonly hintFades?: boolean;
}

export class Round {
  readonly mode: Mode;
  readonly activeSet: readonly Letter[];
  readonly #random: Random;
  /** The rewards' own stream, so a cheer or a fancy hit never changes which letters fall. */
  readonly #rewardsRandom: Random;
  #progress: Progress;
  #rewards: Rewards = startRewards();
  #weather: Weather = startWeather();
  #letters: FallingLetter[] = [];
  #nextId = 1;
  /** Seconds since the last spawn. Starts high, so the first letter comes at once. */
  #sinceSpawn = Number.POSITIVE_INFINITY;
  /** Game seconds stepped so far: the clock key mashing is measured on. */
  #clock = 0;
  #mashing: Mashing = NOT_MASHING;
  /** Whether anyone is playing, on the same clock. */
  #idle: Idle = seen(0);
  /**
   * The lives and the weather when someone was last seen. With lives (Reto),
   * the pause for nobody playing puts them back: the letters that fell while
   * she was away cost nothing (SPEC: Mechanics, Nobody playing).
   */
  #whenSeen: { readonly lives: number | null; readonly weather: Weather };
  /** When the level-up's celebration ends, on the same clock; null when none is on. */
  #celebrateUntil: number | null = null;
  readonly #hintFades: boolean;
  #help: HintHelp = NO_HELP;
  /** What `targetChanged` last said, to send it again only when it changes. */
  #target: { readonly id: number | null; readonly lit: boolean; readonly help: boolean } = {
    id: null,
    lit: false,
    help: false,
  };

  /**
   * @param random the letters' stream: which letter, spot, color and speed
   * @param activeSet the letters this game uses; must not be empty
   * @param rewardsRandom the rewards' own stream (`rewardsRandom()` from the
   *   game's seed); which phrase a cheer says, and which hits are fancy
   */
  constructor(
    random: Random,
    mode: Mode,
    activeSet: readonly Letter[],
    rewardsRandom: Random,
    { startLevel = 1, hintFades = true }: RoundOptions = {},
  ) {
    if (activeSet.length === 0) {
      throw new RangeError('A round needs a non-empty letter set');
    }
    this.#random = random;
    this.#rewardsRandom = rewardsRandom;
    this.mode = mode;
    this.activeSet = activeSet;
    this.#progress = startProgress(mode, startLevel);
    this.#hintFades = hintFades;
    this.#whenSeen = { lives: this.#progress.lives, weather: this.#weather };
  }

  /** Letters caught this game. The score grows faster at higher levels (SPEC: Mechanics, Hit). */
  get hits(): number {
    return this.#rewards.hits;
  }

  /** The letters on screen, in spawn order. */
  get letters(): readonly FallingLetter[] {
    return this.#letters;
  }

  get progress(): Progress {
    return this.#progress;
  }

  /** The clouds and whether it's raining; sunny at the start. */
  get weather(): WeatherView {
    return { clouds: this.#weather.clouds, raining: this.#weather.raining };
  }

  get over(): boolean {
    return this.#progress.over;
  }

  /** Whether a level-up's celebration is on, when the letters hold and keys do nothing. */
  get celebrating(): boolean {
    return this.#celebrateUntil !== null;
  }

  /** Whether a calm down from key mashing is on, when keys do nothing. */
  get calming(): boolean {
    return calming(this.#mashing);
  }

  /**
   * Someone is here though no key came, as when the player resumes a paused
   * game: the wait for nobody playing starts over.
   */
  playerSeen(): void {
    this.#see();
  }

  /**
   * Advances the round by `seconds`: letters fall, those that reach the
   * bottom are misses, and a new letter spawns when the level allows one.
   * Ends with `idle` when nobody is playing. During a level-up's celebration
   * the letters hold, and nobody playing isn't counted; the step that ends
   * it starts with `celebrationOver`. Does nothing once the round is over.
   *
   * @param letterWidth one letter's width, spacing included, as a fraction
   *   of the play area's width, in (0, 1]
   */
  step(seconds: number, letterWidth: number): RoundEvent[] {
    if (this.over) {
      return [];
    }
    const events: RoundEvent[] = [];
    this.#clock += seconds;
    const passed = timePassed(this.#mashing, this.#clock);
    this.#mashing = passed.mashing;
    if (passed.calmOver) {
      events.push({ type: 'calmOver' });
    }
    if (this.#celebrateUntil !== null) {
      // She's watching the celebration, not gone: the wait for nobody playing starts at its end.
      this.#see();
      if (this.#clock < this.#celebrateUntil) {
        return events;
      }
      this.#celebrateUntil = null;
      events.push({ type: 'celebrationOver' });
    }
    this.#letters = this.#letters.map((letter) => ({ ...letter, y: letter.y + letter.speed * seconds }));

    // A game-ending miss while nobody is playing pauses the game instead (Reto).
    let away = false;
    for (const letter of this.#letters.filter((l) => l.y >= 1)) {
      this.#remove(letter.id);
      const result = scoreMiss(this.#progress);
      this.#progress = result.progress;
      events.push({ type: 'miss', letter, lives: result.progress.lives, level: result.progress.level });
      this.#idle = letterMissed(this.#idle);
      this.#help = helpAfterMiss(this.#help);
      this.#changeWeather(weatherAfterMiss(this.mode, this.#weather), events);
      if (result.gameOver && !this.calming && this.#idle.missesInARow >= IDLE.missesInARowToSaveGame) {
        // Not over: the pause at the end of this step gives these lives back.
        this.#progress = { ...this.#progress, over: false };
        away = true;
        continue;
      }
      if (result.gameOver) {
        this.#letters = [];
        if (this.calming) {
          // Nothing is left to calm down from; the keyboard hint stops dimming.
          this.#mashing = NOT_MASHING;
          events.push({ type: 'calmOver' });
        }
        events.push({ type: 'gameOver', mode: this.mode, score: this.#progress.score });
        this.#checkTarget(events);
        return events;
      }
    }

    this.#sinceSpawn += seconds;
    this.#spawn(letterWidth, events);
    this.#checkTarget(events);
    if (this.calming || passed.calmOver) {
      // Mashing is someone at the keys, not nobody: the letters she can't
      // catch during a calm down don't count, and the wait starts at its end.
      this.#see();
    } else if (away || nobodyPlaying(this.#idle, this.#clock)) {
      this.#giveBackLives(events);
      this.#see();
      events.push({ type: 'idle', lives: this.#progress.lives });
    }
    return events;
  }

  /**
   * A typed letter: a hit if it's falling now, otherwise a wrong key. Nothing
   * once the round is over, during a calm down, or during a level-up's
   * celebration (not even a wrong key's boop). A key that makes it key
   * mashing (SPEC: Mechanics, Key mashing) starts a calm down instead.
   */
  type(key: Letter): RoundEvent[] {
    if (this.over) {
      return [];
    }
    // Any key is someone playing, even one that does nothing during a calm down.
    this.#see();
    if (this.calming || this.celebrating) {
      return [];
    }
    const onScreen = this.#letters.map((l) => l.letter);
    const letter = this.#letters.find((l) => l.letter === key);
    const wrong = matchLetter(key, this.activeSet, onScreen) === 'wrongKey' || letter === undefined;
    const pressed = keyPressed(this.#mashing, this.#clock, wrong);
    this.#mashing = pressed.mashing;
    if (pressed.calmDown) {
      return [{ type: 'calmDown' }];
    }
    if (wrong || letter === undefined) {
      return [{ type: 'wrongKey', key }];
    }
    this.#remove(letter.id);
    const result = scoreHit(this.#progress);
    this.#progress = result.progress;
    this.#help = helpAfterHit(this.#help);
    const reward = rewardAfterHit(
      this.#rewards,
      this.#rewardsRandom,
      isCheerHit(this.#progress.hitsTowardLevel, result.leveledUp),
    );
    this.#rewards = reward.rewards;
    const events: RoundEvent[] = [
      {
        type: 'hit',
        letter,
        score: this.#progress.score,
        points: result.points,
        towardLevel: this.#progress.hitsTowardLevel,
        fancy: reward.fancy,
      },
    ];
    if (result.leveledUp) {
      const { rewards, show } = rewardAtLevelUp(this.#rewards, this.#rewardsRandom);
      this.#rewards = rewards;
      events.push({ type: 'levelUp', mode: this.mode, level: this.#progress.level, show });
      this.#celebrateUntil = this.#clock + LEVEL_UP.celebrationSeconds;
    }
    if (reward.cheer !== null) {
      const show = cheerShow(this.#progress.hitsTowardLevel);
      events.push({ type: 'cheer', phrase: reward.cheer, hits: reward.rewards.hits, show, letter });
    }
    const cloudsBefore = this.#weather.clouds;
    this.#changeWeather(weatherAfterHit(this.mode, this.#weather), events);
    const { lives } = this.#progress;
    if (lives !== null && this.#weather.clouds < cloudsBefore) {
      // Reto: the cloud was a life lost, and it comes back.
      this.#progress = { ...this.#progress, lives: lives + 1 };
      events.push({ type: 'healed', lives: lives + 1 });
    }
    this.#checkTarget(events);
    return events;
  }

  /**
   * Puts a given letter on screen now, for the debug hook's `spawn()`. It is
   * a normal spawn in every other way: its fall speed varies like any other,
   * and it counts toward the most letters on screen. The time until the next
   * regular letter doesn't change. Nothing once the round is over.
   *
   * @param letterWidth as for `step()`
   * @param x the letter's center as a fraction of the width, moved in if it
   *   would stick out; a random free spot if left out
   * @throws RangeError if the letter isn't in the set or is already on
   *   screen, if `x` isn't in [0, 1], or if no spot is free
   */
  spawn(letter: Letter, letterWidth: number, x?: number): RoundEvent[] {
    if (this.over) {
      return [];
    }
    if (!this.activeSet.includes(letter)) {
      throw new RangeError(`${letter} is not in this game's letters (${this.activeSet.join(' ')})`);
    }
    if (this.#letters.some((l) => l.letter === letter)) {
      throw new RangeError(`${letter} is already on screen`);
    }
    let center: number;
    if (x === undefined) {
      const spot = pickSpot(
        this.#random,
        this.#letters.map((l) => l.x),
        letterWidth,
      );
      if (spot.kind === 'wait') {
        throw new RangeError('No free spot for another letter; pass x');
      }
      center = spot.value;
    } else {
      if (!(x >= 0 && x <= 1)) {
        throw new RangeError(`x must be from 0 to 1, got ${x}`);
      }
      center = Math.min(Math.max(x, letterWidth / 2), 1 - letterWidth / 2);
    }
    const level = difficulty(this.mode, this.#progress.level);
    const spawned: FallingLetter = {
      id: this.#nextId++,
      letter,
      x: center,
      y: 0,
      speed: letterFallSpeed(this.#random, level),
      color: this.#pickColor(),
    };
    this.#letters.push(spawned);
    const events: RoundEvent[] = [{ type: 'spawned', letter: spawned }];
    this.#checkTarget(events);
    return events;
  }

  #pickColor(): LetterColor {
    return pickColor(
      this.#random,
      LOOK.letterColors,
      this.#letters.map((l) => l.color),
    );
  }

  /** Keeps the new weather, and reports it if it looks different. */
  /** Someone is here: a key, a tap, the start, a resume. The wait for nobody playing starts over. */
  #see(): void {
    this.#idle = seen(this.#clock);
    this.#whenSeen = { lives: this.#progress.lives, weather: this.#weather };
  }

  /** With lives (Reto), the letters that fell while nobody was playing give back their lives and clouds. */
  #giveBackLives(events: RoundEvent[]): void {
    if (this.#whenSeen.lives === null) return;
    this.#progress = { ...this.#progress, lives: this.#whenSeen.lives, over: false };
    this.#changeWeather(this.#whenSeen.weather, events);
  }

  #changeWeather(next: Weather, events: RoundEvent[]): void {
    const changed = !sameView(next, this.#weather);
    this.#weather = next;
    if (changed) {
      events.push({ type: 'weather', clouds: next.clouds, raining: next.raining });
    }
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
      speed: letterFallSpeed(this.#random, level),
      color: this.#pickColor(),
    };
    this.#letters.push(spawned);
    this.#sinceSpawn = 0;
    events.push({ type: 'spawned', letter: spawned });
  }

  /**
   * Emits `targetChanged` when the lowest letter on screen is a different one,
   * when its key lights up (it has fallen past the level's line), or when
   * the hint's help comes or goes. It goes by id, so a letter that falls
   * again with a new color counts.
   */
  #checkTarget(events: RoundEvent[]): void {
    let lowest: FallingLetter | undefined;
    for (const letter of this.#letters) {
      if (lowest === undefined || letter.y > lowest.y) {
        lowest = letter;
      }
    }
    const help = this.#help.helping;
    const line = lightLine(difficulty(this.mode, this.#progress.level), this.#help, this.#hintFades);
    const id = lowest?.id ?? null;
    const lit = lowest !== undefined && isLit(lowest.y, line);
    const last = this.#target;
    if (id === last.id && lit === last.lit && help === last.help) {
      return;
    }
    this.#target = { id, lit, help };
    events.push(
      lowest === undefined
        ? { type: 'targetChanged', letter: null, color: null, lit: false, help }
        : { type: 'targetChanged', letter: lowest.letter, color: lowest.color, lit, help },
    );
  }
}
