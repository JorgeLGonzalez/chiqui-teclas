import { describe, expect, it } from 'vitest';
import { createRandom } from './random';
import { nextLetter, pickColor, pickSpot, type SpawnChoice } from './spawning';

function value<T>(choice: SpawnChoice<T>): T {
  if (choice.kind !== 'ready') {
    throw new Error('Expected a value, got "wait"');
  }
  return choice.value;
}

describe('nextLetter', () => {
  it('picks from the active set', () => {
    const random = createRandom(1);
    const set = ['A', 'E', 'I', 'O', 'U'];
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      seen.add(value(nextLetter(random, set, [])));
    }
    expect([...seen].sort()).toEqual(set);
  });

  it('never picks a letter already on screen', () => {
    const random = createRandom(2);
    const set = ['A', 'E', 'I', 'O', 'U'];
    for (let i = 0; i < 200; i++) {
      expect(['E', 'O']).toContain(value(nextLetter(random, set, ['A', 'I', 'U'])));
    }
  });

  it('picks the only letter left', () => {
    expect(nextLetter(createRandom(3), ['A', 'N'], ['N'])).toEqual({ kind: 'ready', value: 'A' });
  });

  it('waits when every letter in the set is on screen', () => {
    expect(nextLetter(createRandom(4), ['A', 'N'], ['N', 'A'])).toEqual({ kind: 'wait' });
  });

  it('ignores letters on screen that are not in the set', () => {
    expect(nextLetter(createRandom(5), ['A'], ['B', 'C'])).toEqual({ kind: 'ready', value: 'A' });
  });

  it('gives the same letters for the same seed', () => {
    const run = () => {
      const random = createRandom(99);
      return Array.from({ length: 20 }, () => value(nextLetter(random, ['J', 'O', 'S', 'E'], [])));
    };
    expect(run()).toEqual(run());
  });

  it('rejects an empty letter set', () => {
    expect(() => nextLetter(createRandom(6), [], [])).toThrow(RangeError);
  });
});

describe('pickSpot', () => {
  const width = 0.1;

  /** True if letters centered at a and b, each `width` wide, share any horizontal space. */
  function overlaps(a: number, b: number): boolean {
    // A little slack for floating-point rounding; touching is allowed.
    return Math.abs(a - b) < width - 1e-9;
  }

  it('keeps the whole letter inside the play area', () => {
    const random = createRandom(7);
    for (let i = 0; i < 1000; i++) {
      const x = value(pickSpot(random, [], width));
      expect(x).toBeGreaterThanOrEqual(width / 2);
      expect(x).toBeLessThanOrEqual(1 - width / 2);
    }
  });

  it('never overlaps a letter on screen', () => {
    const random = createRandom(8);
    const onScreen = [0.12, 0.5, 0.71, 0.93];
    for (let i = 0; i < 1000; i++) {
      const x = value(pickSpot(random, onScreen, width));
      for (const other of onScreen) {
        expect(overlaps(x, other), `${x} overlaps ${other}`).toBe(false);
      }
    }
  });

  it('fills the screen without overlaps until there is no room, then waits', () => {
    const random = createRandom(9);
    const placed: number[] = [];
    for (;;) {
      const choice = pickSpot(random, placed, width);
      if (choice.kind === 'wait') {
        break;
      }
      for (const other of placed) {
        expect(overlaps(choice.value, other)).toBe(false);
      }
      placed.push(choice.value);
      expect(placed.length).toBeLessThanOrEqual(1 / width);
    }
    // Random gaps waste some room, but at least half the width gets used.
    expect(placed.length).toBeGreaterThanOrEqual(1 / width / 2);
  });

  it('waits when letters cover the whole width', () => {
    const full = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95];
    expect(pickSpot(createRandom(10), full, width)).toEqual({ kind: 'wait' });
  });

  it('waits when the gaps left are all narrower than a letter', () => {
    // Gaps of 0.08 between letters, and 0.09 at each edge.
    expect(pickSpot(createRandom(11), [0.14, 0.32, 0.5, 0.68, 0.86], width)).toEqual({ kind: 'wait' });
  });

  it('finds the one gap that fits', () => {
    // The only room left is between 0.4 and 0.6: one letter, centered from 0.45 to 0.55.
    const onScreen = [0.05, 0.15, 0.25, 0.35, 0.65, 0.75, 0.85, 0.95];
    const random = createRandom(12);
    for (let i = 0; i < 50; i++) {
      const x = value(pickSpot(random, onScreen, width));
      expect(x).toBeGreaterThanOrEqual(0.45);
      expect(x).toBeLessThanOrEqual(0.55);
    }
  });

  it('places a letter as wide as the play area in the middle, then waits', () => {
    expect(pickSpot(createRandom(13), [], 1)).toEqual({ kind: 'ready', value: 0.5 });
    expect(pickSpot(createRandom(13), [0.5], 1)).toEqual({ kind: 'wait' });
  });

  it('spreads spots over the whole free width', () => {
    const random = createRandom(14);
    let left = 0;
    for (let i = 0; i < 2000; i++) {
      if (value(pickSpot(random, [], width)) < 0.5) {
        left += 1;
      }
    }
    expect(left).toBeGreaterThan(800);
    expect(left).toBeLessThan(1200);
  });

  it('gives the same spots for the same seed', () => {
    const run = () => {
      const random = createRandom(15);
      return Array.from({ length: 20 }, () => value(pickSpot(random, [0.3, 0.6], width)));
    };
    expect(run()).toEqual(run());
  });

  it('rejects a letter width outside (0, 1]', () => {
    for (const bad of [0, -0.1, 1.5, Number.NaN]) {
      expect(() => pickSpot(createRandom(16), [], bad)).toThrow(RangeError);
    }
  });
});

describe('pickColor', () => {
  const palette = ['red', 'orange', 'yellow', 'green'] as const;

  it('never picks a color already on screen while another is free', () => {
    const random = createRandom(21);
    for (let i = 0; i < 200; i++) {
      expect(pickColor(random, palette, ['red', 'yellow', 'green'])).toBe('orange');
    }
  });

  it('picks every free color', () => {
    const random = createRandom(22);
    const seen = new Set(Array.from({ length: 200 }, () => pickColor(random, palette, ['red'])));
    expect([...seen].sort()).toEqual(['green', 'orange', 'yellow']);
  });

  it('picks any color when every one is on screen', () => {
    expect(palette).toContain(pickColor(createRandom(23), palette, [...palette]));
  });

  it('is the same for the same seed', () => {
    const run = (seed: number) => {
      const random = createRandom(seed);
      return Array.from({ length: 20 }, () => pickColor(random, palette, []));
    };
    expect(run(24)).toEqual(run(24));
  });

  it('needs a palette', () => {
    expect(() => pickColor(createRandom(25), [], [])).toThrow(RangeError);
  });
});
