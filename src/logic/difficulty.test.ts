import { describe, expect, it } from 'vitest';
import { FALLING, LEVEL_UP, MODES, type Mode } from '../config';
import { difficulty, letterFallSpeed } from './difficulty';
import { createRandom } from './random';

const modes: Mode[] = ['relaxed', 'challenge'];

describe('difficulty', () => {
  it.each(modes)('starts %s mode at the Modes table values', (mode) => {
    expect(difficulty(mode, 1)).toEqual({
      fallSpeed: 1 / MODES[mode].fallSeconds,
      spawnGapSeconds: MODES[mode].spawnGapSeconds,
      maxLetters: MODES[mode].startingMaxLetters,
    });
  });

  it.each(modes)('applies each level-up step once per level in %s mode', (mode) => {
    const one = difficulty(mode, 1);
    const two = difficulty(mode, 2);
    expect(two.fallSpeed).toBeCloseTo(one.fallSpeed * LEVEL_UP.fallSpeed.multiplier);
    expect(two.spawnGapSeconds).toBeCloseTo(one.spawnGapSeconds * LEVEL_UP.spawnGap.multiplier);
    expect(two.maxLetters).toBe(one.maxLetters + LEVEL_UP.lettersOnScreen.step);
  });

  it('matches hand-worked values for challenge level 3', () => {
    const three = difficulty('challenge', 3);
    expect(three.fallSpeed).toBeCloseTo((1 / 6) * 1.21);
    expect(three.spawnGapSeconds).toBeCloseTo(1.8 * 0.81);
    expect(three.maxLetters).toBe(4);
  });

  it('never gets easier as the level goes up', () => {
    let previous = difficulty('challenge', 1);
    for (let level = 2; level <= 100; level++) {
      const current = difficulty('challenge', level);
      expect(current.fallSpeed).toBeGreaterThanOrEqual(previous.fallSpeed);
      expect(current.spawnGapSeconds).toBeLessThanOrEqual(previous.spawnGapSeconds);
      expect(current.maxLetters).toBeGreaterThanOrEqual(previous.maxLetters);
      previous = current;
    }
  });

  it('grows each setting up to its cap and stops there', () => {
    expect(difficulty('challenge', 100)).toEqual({
      fallSpeed: 1 / LEVEL_UP.fallSpeed.shortestFallSeconds,
      spawnGapSeconds: LEVEL_UP.spawnGap.shortestSeconds,
      maxLetters: LEVEL_UP.lettersOnScreen.most,
    });
  });

  it('reaches the letters-on-screen cap and holds it', () => {
    const { most, step } = LEVEL_UP.lettersOnScreen;
    const capLevel = 1 + Math.ceil((most - MODES.challenge.startingMaxLetters) / step);
    expect(difficulty('challenge', capLevel - 1).maxLetters).toBeLessThan(most);
    expect(difficulty('challenge', capLevel).maxLetters).toBe(most);
    expect(difficulty('challenge', capLevel + 1).maxLetters).toBe(most);
  });

  it('allows relaxed levels up to its highest level only', () => {
    const top = MODES.relaxed.maxLevel ?? Number.NaN;
    expect(top).toBe(3);
    expect(() => difficulty('relaxed', top)).not.toThrow();
    expect(() => difficulty('relaxed', top + 1)).toThrow(RangeError);
  });

  it('rejects a level that is not a whole number of 1 or more', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => difficulty('challenge', bad)).toThrow(RangeError);
    }
  });
});

describe('letterFallSpeed', () => {
  const base = difficulty('relaxed', 1).fallSpeed;

  it('is the base speed plus or minus the configured variation', () => {
    const random = createRandom(21);
    for (let i = 0; i < 1000; i++) {
      const speed = letterFallSpeed(random, base);
      expect(speed).toBeGreaterThanOrEqual(base * (1 - FALLING.speedVariation));
      expect(speed).toBeLessThan(base * (1 + FALLING.speedVariation));
    }
  });

  it('varies both ways around the base speed', () => {
    const random = createRandom(22);
    const speeds = Array.from({ length: 200 }, () => letterFallSpeed(random, base));
    expect(Math.min(...speeds)).toBeLessThan(base * (1 - FALLING.speedVariation / 2));
    expect(Math.max(...speeds)).toBeGreaterThan(base * (1 + FALLING.speedVariation / 2));
  });

  it('is in screen heights per second, so it falls the screen in about the mode’s time', () => {
    const random = createRandom(23);
    const seconds = 1 / letterFallSpeed(random, base);
    expect(seconds).toBeGreaterThan(MODES.relaxed.fallSeconds / (1 + FALLING.speedVariation));
    expect(seconds).toBeLessThanOrEqual(MODES.relaxed.fallSeconds / (1 - FALLING.speedVariation));
  });

  it('never falls faster than the cap, even at the capped base speed', () => {
    const capped = difficulty('challenge', 100).fallSpeed;
    const random = createRandom(24);
    for (let i = 0; i < 200; i++) {
      expect(letterFallSpeed(random, capped)).toBeLessThanOrEqual(1 / LEVEL_UP.fallSpeed.shortestFallSeconds);
    }
  });

  it('gives the same speeds for the same seed', () => {
    const run = () => {
      const random = createRandom(25);
      return Array.from({ length: 10 }, () => letterFallSpeed(random, base));
    };
    expect(run()).toEqual(run());
  });

  it('rejects a base speed that is not positive', () => {
    for (const bad of [0, -1, Number.NaN]) {
      expect(() => letterFallSpeed(createRandom(26), bad)).toThrow(RangeError);
    }
  });
});
