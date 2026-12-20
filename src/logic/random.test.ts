import { describe, expect, it } from 'vitest';
import { createRandom, type Random } from './random';

function draws(random: Random, count: number): number[] {
  return Array.from({ length: count }, () => random.next());
}

describe('createRandom', () => {
  it('gives the same sequence for the same seed', () => {
    expect(draws(createRandom(42), 100)).toEqual(draws(createRandom(42), 100));
  });

  it('gives different sequences for different seeds', () => {
    const sequences = [0, 1, 2, 123, -1, 2 ** 31].map((seed) => draws(createRandom(seed), 10).join());
    expect(new Set(sequences).size).toBe(sequences.length);
  });

  it('keeps the mulberry32 sequence, so old seeds still replay', () => {
    // Seed 0's first draw is mulberry32's published reference value.
    expect(createRandom(0).next()).toBe(0.26642920868471265);
    expect(draws(createRandom(123), 5)).toEqual([
      0.7872516233474016, 0.1785435655619949, 0.49531551403924823, 0.23136196262203157, 0.375791602069512,
    ]);
  });

  it('rejects a seed that is not an integer', () => {
    expect(() => createRandom(1.5)).toThrow(RangeError);
    expect(() => createRandom(Number.NaN)).toThrow(RangeError);
  });

  it('keeps next() in [0, 1)', () => {
    for (const value of draws(createRandom(7), 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('keeps int() in [min, max] and reaches both ends', () => {
    const random = createRandom(7);
    const seen = new Set<number>();
    for (let i = 0; i < 10_000; i++) {
      const value = random.int(-2, 3);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(-2);
      expect(value).toBeLessThanOrEqual(3);
      seen.add(value);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3]);
  });

  it('returns min from int() when min equals max', () => {
    expect(createRandom(7).int(4, 4)).toBe(4);
  });

  it('rejects bad int() bounds', () => {
    const random = createRandom(7);
    expect(() => random.int(3, 2)).toThrow(RangeError);
    expect(() => random.int(0.5, 2)).toThrow(RangeError);
  });

  it('keeps float() in [min, max)', () => {
    const random = createRandom(7);
    for (let i = 0; i < 10_000; i++) {
      const value = random.float(-0.15, 0.15);
      expect(value).toBeGreaterThanOrEqual(-0.15);
      expect(value).toBeLessThan(0.15);
    }
    expect(() => random.float(1, 0)).toThrow(RangeError);
  });

  it('picks only from the array and reaches every item', () => {
    const random = createRandom(7);
    const vowels = ['A', 'E', 'I', 'O', 'U'] as const;
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const letter = random.pick(vowels);
      expect(vowels).toContain(letter);
      seen.add(letter);
    }
    expect(seen.size).toBe(vowels.length);
  });

  it('rejects pick() from an empty array', () => {
    expect(() => createRandom(7).pick([])).toThrow(RangeError);
  });
});
