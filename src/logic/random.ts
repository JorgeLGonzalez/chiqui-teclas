/**
 * The one seeded random generator for all game code (SPEC: Built for AI agents,
 * Repeatable games). The same seed always gives the same sequence, so any game
 * can be replayed exactly.
 *
 * The algorithm is mulberry32: a 32-bit state, small, fast, and good enough
 * for picking letters, spots, colors and speeds. Changing it changes every
 * seeded game, so the golden values in `random.test.ts` pin it down.
 */
export interface Random {
  /** A float in [0, 1). */
  next(): number;
  /** An integer in [min, max], both ends included. */
  int(min: number, max: number): number;
  /** A float in [min, max). */
  float(min: number, max: number): number;
  /** One item of a non-empty array, each equally likely. Items can't be null or undefined. */
  pick<T extends NonNullable<unknown>>(items: readonly T[]): T;
}

/** Creates a generator. `seed` must be an integer; it is reduced to 32 bits. */
export function createRandom(seed: number): Random {
  if (!Number.isInteger(seed)) {
    throw new RangeError(`Seed must be an integer, got ${seed}`);
  }
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new RangeError(`int() needs integer bounds, got ${min} and ${max}`);
    }
    if (min > max) {
      throw new RangeError(`int() needs min <= max, got ${min} and ${max}`);
    }
    return min + Math.floor(next() * (max - min + 1));
  }

  function float(min: number, max: number): number {
    if (min > max) {
      throw new RangeError(`float() needs min <= max, got ${min} and ${max}`);
    }
    return min + next() * (max - min);
  }

  function pick<T extends NonNullable<unknown>>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('pick() needs a non-empty array');
    }
    const item = items[int(0, items.length - 1)];
    if (item === undefined) {
      throw new RangeError('pick() hit a hole in a sparse array');
    }
    return item;
  }

  return { next, int, float, pick };
}
