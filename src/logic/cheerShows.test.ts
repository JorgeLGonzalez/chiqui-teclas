import { describe, expect, it } from 'vitest';
import { LEVEL_UP, REWARDS } from '../config';
import { cheerShow, danceAt, parrotAt, rainbowAt, rainbowPlace } from './cheerShows';

const { rainbow, parrots, dance } = REWARDS.shows;
const moments = Array.from({ length: 51 }, (_, i) => i / 50);

describe('cheerShow', () => {
  it('builds up: only the sun at 10, then a rainbow, parrots and a dance, and none at the level-up', () => {
    expect([10, 20, 30, 40, 0].map(cheerShow)).toEqual([null, 'rainbow', 'parrots', 'dance', null]);
    expect(LEVEL_UP.hitsPerLevel).toBe(50);
  });
});

describe('the rainbow', () => {
  it('draws itself from one foot to the other, then fades', () => {
    expect(rainbowAt(0).drawn).toBe(0);
    expect(rainbowAt(rainbow.drawnBy)).toEqual({ drawn: 1, alpha: rainbow.alpha });
    expect(rainbowAt(1).alpha).toBeCloseTo(0);
  });

  it('with reduced motion is whole all along, and only fades', () => {
    for (const t of moments) expect(rainbowAt(t, true).drawn).toBe(1);
    expect(rainbowAt(0, true).alpha).toBe(0);
    expect(rainbowAt(0.5, true).alpha).toBe(rainbow.alpha);
  });

  it.each([
    [1024, 520],
    [375, 580],
    [1600, 300],
  ])('fits a play area %i by %i', (width, ground) => {
    const { x, y, radius } = rainbowPlace(width, ground);
    expect(x - radius).toBeGreaterThanOrEqual(0);
    expect(x + radius).toBeLessThanOrEqual(width);
    expect(y - radius).toBeGreaterThanOrEqual(0);
  });
});

describe('the parrots', () => {
  it('fly from off the left side to off the right, all of them', () => {
    for (let i = 0; i < parrots.count; i += 1) {
      expect(parrotAt(0, i, 1000, 500, 80).x).toBeLessThanOrEqual(-80);
      expect(parrotAt(1, i, 1000, 500, 80).x).toBeGreaterThanOrEqual(1000 + 80 - 1e-6);
    }
  });

  it('stay in the play area’s height, beating their wings', () => {
    const all = moments.flatMap((t) => Array.from({ length: parrots.count }, (_, i) => parrotAt(t, i, 1000, 500, 60)));
    for (const { y } of all) {
      expect(y).toBeGreaterThan(30);
      expect(y).toBeLessThan(470);
    }
    expect(new Set(all.map((parrot) => parrot.wingsUp)).size).toBe(2);
  });
});

describe('the dance', () => {
  it('starts and ends standing still, neighbors leaning opposite ways between', () => {
    for (const t of [0, 1]) {
      expect(danceAt(t, 0).lean).toBeCloseTo(0);
      expect(danceAt(t, 0).stretch).toBeCloseTo(1);
    }
    for (const t of moments) {
      expect(danceAt(t, 0).lean).toBeCloseTo(-danceAt(t, 1).lean);
      expect(Math.abs(danceAt(t, 0).lean)).toBeLessThanOrEqual(dance.leanDegrees);
    }
    expect(Math.max(...moments.map((t) => danceAt(t, 0).lean))).toBeGreaterThan(dance.leanDegrees * 0.8);
  });
});
