import { describe, expect, it } from 'vitest';
import { GARDEN } from '../config';
import { addButterfly, flutter, resettle, wings, type Flock } from './butterflies';

const { spots, most, closed } = GARDEN.butterflies;
const places = (flock: Flock) => flock.map(({ plant, spot }) => `${plant}:${spot}`);

/** A garden at `level` after this many butterflies, all caught at `x`. */
function grow(count: number, level: number, x = 0.5): Flock {
  let flock: Flock = [];
  for (let id = 0; id < count; id += 1) flock = addButterfly(flock, id, x, level).flock;
  return flock;
}

describe('addButterfly', () => {
  it('settles on the nearest plant, then on its other spots, then on the next plant', () => {
    // At level 3: the fern at 0.46, the bromeliad at 0.6 and the hibiscus at 0.31.
    expect(places(addButterfly([], 0, 0.3, 3).flock)).toEqual(['amapola:0']);
    const flock = grow(spots.length + 1, 3, 0.45);
    expect(places(flock).slice(0, spots.length)).toEqual(spots.map((_, i) => `helecho:${i}`));
    expect(flock.at(-1)?.plant).not.toBe('helecho');
  });

  it('never puts two on one perch, nor has more than the most; the oldest leaves', () => {
    const flock = grow(most, 8);
    expect(new Set(places(flock)).size).toBe(most);
    const change = addButterfly(flock, 99, 0.5, 8);
    expect(change.leaving).toEqual([0]);
    expect(change.flock).toHaveLength(most);
    expect(change.flock.at(-1)?.id).toBe(99);
  });

  it('makes room when the one plant is full', () => {
    const change = addButterfly(grow(spots.length, 1), 99, 0.5, 1);
    expect(change.leaving).toEqual([0]);
    expect(new Set(places(change.flock)).size).toBe(spots.length);
  });
});

describe('resettle', () => {
  it('moves those on a lost plant to one that’s still there, or away if it’s full', () => {
    const one = addButterfly([], 7, 0.6, 2).flock;
    expect(places(one)).toEqual(['bromelia:0']);
    expect(resettle(one, 1)).toEqual({ flock: [{ id: 7, plant: 'helecho', spot: 0 }], leaving: [] });
    const full = grow(spots.length * 2, 2);
    const change = resettle(full, 1);
    expect(change.flock).toHaveLength(spots.length);
    expect(change.leaving).toHaveLength(spots.length);
  });

  it('leaves the others where they are when a plant grows', () => {
    const flock = grow(3, 2);
    expect(resettle(flock, 3)).toEqual({ flock, leaving: [] });
  });
});

describe('flutter and wings', () => {
  it('starts and ends exactly in place, and wanders no more than its sway from the way there', () => {
    const from = { x: 100, y: 50 };
    const to = { x: 400, y: 500 };
    expect(flutter(0, from, to, 40)).toEqual(from);
    expect(flutter(1, from, to, 40).x).toBeCloseTo(to.x);
    expect(flutter(1, from, to, 40).y).toBeCloseTo(to.y);
    for (let t = 0; t <= 1; t += 0.05) {
      expect(Math.abs(flutter(t, from, to, 40).x - flutter(t, from, to, 0).x)).toBeLessThanOrEqual(40 + 1e-9);
    }
  });

  it('opens and closes the wings, never all the way', () => {
    for (let ms = 0; ms < 3000; ms += 37) {
      expect(wings(ms, false)).toBeGreaterThanOrEqual(closed);
      expect(wings(ms, true)).toBeLessThanOrEqual(1);
    }
  });
});
