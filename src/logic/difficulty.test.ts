import { describe, expect, it } from 'vitest';
import { FALLING, LEVEL_UP, LEVELS, type HintKeys, type Mode } from '../config';
import { difficulty, letterFallSpeed, startingLevel } from './difficulty';
import { createRandom } from './random';

const MODE_NAMES: readonly Mode[] = ['relaxed', 'challenge'];
const KEYS_ORDER: readonly HintKeys[] = ['all', 'row', 'none'];

describe('difficulty', () => {
  it.each(MODE_NAMES)('uses each row of the %s level table for its level', (mode) => {
    LEVELS[mode].forEach((row, index) => {
      expect(difficulty(mode, index + 1)).toEqual({
        fallSpeed: 1 / row.fallSeconds,
        spawnGapSeconds: row.spawnGapSeconds,
        maxLetters: row.maxLetters,
        speedSpread: row.speedSpread,
        hintLight: row.hintLight,
        hintKeys: row.hintKeys,
      });
    });
  });

  it.each(MODE_NAMES)('holds at the last row of the %s table past its end', (mode) => {
    const table = LEVELS[mode];
    const last = difficulty(mode, table.length);
    expect(difficulty(mode, table.length + 1)).toEqual(last);
    expect(difficulty(mode, 100)).toEqual(last);
  });

  it.each(MODE_NAMES)('never gets easier from one level to the next in %s', (mode) => {
    let previous = difficulty(mode, 1);
    for (let level = 2; level <= LEVELS[mode].length + 2; level++) {
      const current = difficulty(mode, level);
      expect(current.fallSpeed).toBeGreaterThanOrEqual(previous.fallSpeed);
      expect(current.spawnGapSeconds).toBeLessThanOrEqual(previous.spawnGapSeconds);
      expect(current.maxLetters).toBeGreaterThanOrEqual(previous.maxLetters);
      expect(current.speedSpread).toBeGreaterThanOrEqual(previous.speedSpread);
      // The hint never helps more: it lights no sooner, and shows no more keys.
      expect(current.hintLight ?? Infinity).toBeGreaterThanOrEqual(previous.hintLight ?? Infinity);
      expect(KEYS_ORDER.indexOf(current.hintKeys)).toBeGreaterThanOrEqual(KEYS_ORDER.indexOf(previous.hintKeys));
      previous = current;
    }
  });

  it('keeps Relajado gentler than Reto at every level', () => {
    for (let level = 1; level <= LEVELS.challenge.length; level++) {
      const relaxed = difficulty('relaxed', level);
      const challenge = difficulty('challenge', level);
      expect(relaxed.fallSpeed).toBeLessThan(challenge.fallSpeed);
      expect(relaxed.spawnGapSeconds).toBeGreaterThan(challenge.spawnGapSeconds);
      expect(relaxed.maxLetters).toBeLessThanOrEqual(challenge.maxLetters);
    }
  });

  it('rejects a level that is not a whole number of 1 or more', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => difficulty('challenge', bad)).toThrow(RangeError);
    }
  });
});

describe('letterFallSpeed', () => {
  const level1 = difficulty('relaxed', 1);

  it('stays within the level’s speed spread of the base speed', () => {
    const random = createRandom(21);
    for (let i = 0; i < 500; i++) {
      const speed = letterFallSpeed(random, level1);
      expect(speed).toBeGreaterThanOrEqual(level1.fallSpeed * (1 - level1.speedSpread));
      expect(speed).toBeLessThan(level1.fallSpeed * (1 + level1.speedSpread));
    }
  });

  it('actually varies: some letters fall faster than others', () => {
    const random = createRandom(22);
    const speeds = Array.from({ length: 200 }, () => letterFallSpeed(random, level1));
    expect(Math.min(...speeds)).toBeLessThan(level1.fallSpeed * (1 - level1.speedSpread / 2));
    expect(Math.max(...speeds)).toBeGreaterThan(level1.fallSpeed * (1 + level1.speedSpread / 2));
  });

  it('spreads wider at a higher level', () => {
    const top = difficulty('challenge', LEVELS.challenge.length - 2);
    const spread = (level: typeof top, seed: number) => {
      const random = createRandom(seed);
      const ratios = Array.from({ length: 300 }, () => letterFallSpeed(random, level) / level.fallSpeed);
      return Math.max(...ratios) - Math.min(...ratios);
    };
    expect(spread(top, 23)).toBeGreaterThan(spread(difficulty('challenge', 1), 23));
  });

  it('never makes a letter fall faster than the cap, even at the widest spread', () => {
    const capped = difficulty('challenge', 100);
    const random = createRandom(24);
    for (let i = 0; i < 200; i++) {
      expect(letterFallSpeed(random, capped)).toBeLessThanOrEqual(1 / FALLING.shortestFallSeconds);
    }
  });

  it('gives the same speeds for the same seed', () => {
    const run = () => {
      const random = createRandom(25);
      return Array.from({ length: 10 }, () => letterFallSpeed(random, level1));
    };
    expect(run()).toEqual(run());
  });

  it('rejects a base speed that is not positive, or a spread outside 0 to 1', () => {
    for (const bad of [0, -1, Number.NaN]) {
      expect(() => letterFallSpeed(createRandom(26), { fallSpeed: bad, speedSpread: 0.1 })).toThrow(RangeError);
    }
    for (const bad of [-0.1, 1, Number.NaN]) {
      expect(() => letterFallSpeed(createRandom(26), { fallSpeed: 0.1, speedSpread: bad })).toThrow(RangeError);
    }
  });
});

describe('startingLevel', () => {
  it('starts one level below the best, never below 1', () => {
    expect(LEVEL_UP.startBelowBest).toBe(1);
    expect(startingLevel(1)).toBe(1);
    expect(startingLevel(2)).toBe(1);
    expect(startingLevel(3)).toBe(2);
    expect(startingLevel(12)).toBe(11);
  });

  it('rejects a best that is not a whole number of 1 or more', () => {
    for (const bad of [0, -1, 2.5, Number.NaN]) {
      expect(() => startingLevel(bad)).toThrow(RangeError);
    }
  });
});
