import { describe, expect, it } from 'vitest';
import { CELEBRATION } from '../config';
import { choirAt, duskAt, fireworkAt, kiteAt, LEVEL_UP_SHOWS, marcherAt, nextLevelUpShow, type LevelUpShow } from './levelUpShows';
import { createRandom } from './random';

const { fireworks, choir, kites, parranda } = CELEBRATION.shows;
const moments = Array.from({ length: 101 }, (_, i) => i / 100);
const each = (count: number) => Array.from({ length: count }, (_, i) => i);

describe('nextLevelUpShow', () => {
  it('brings each of them, never the same one twice in a row, and the same ones for a seed', () => {
    const play = () => {
      const random = createRandom(3);
      const shows: LevelUpShow[] = [];
      for (let i = 0; i < 60; i += 1) shows.push(nextLevelUpShow(random, shows.at(-1) ?? null));
      return shows;
    };
    const shows = play();
    expect(new Set(shows)).toEqual(new Set(LEVEL_UP_SHOWS));
    shows.forEach((show, i) => expect(show).not.toBe(shows[i - 1]));
    expect(play()).toEqual(shows);
  });
});

describe('the fireworks', () => {
  it('go off at dusk, which comes and goes once', () => {
    expect(duskAt(0)).toBe(0);
    expect(duskAt(1)).toBe(0);
    const dusk = moments.map(duskAt);
    expect(Math.max(...dusk)).toBe(fireworks.duskAlpha);
    const turns = dusk.filter((alpha, i) => i > 1 && Math.sign(alpha - (dusk[i - 1] ?? 0)) * Math.sign((dusk[i - 1] ?? 0) - (dusk[i - 2] ?? 0)) < 0);
    expect(turns).toEqual([]);
  });

  it('each go up, burst in the sky and fade, all before the end', () => {
    for (const i of each(fireworks.count)) {
      const seen = moments.flatMap((t) => fireworkAt(t, i) ?? []);
      expect(seen[0]?.burst).toBeNull();
      expect(seen.at(-1)?.burst).toBeGreaterThan(0.8);
      for (const { x, y, burst } of seen) {
        expect(x).toBeGreaterThanOrEqual(0.1);
        expect(x).toBeLessThanOrEqual(0.9);
        if (burst !== null) expect(y).toBeLessThan(0.5);
      }
      expect(fireworkAt(1, i)).toBeNull();
    }
  });
});

describe('the choir', () => {
  it('pops up across the grass, sings in turn, and goes', () => {
    for (const i of each(choir.count)) {
      expect(choirAt(0, i).scale).toBe(0);
      expect(choirAt(1, i).scale).toBeCloseTo(0);
      expect(choirAt(0.5, i).scale).toBeGreaterThanOrEqual(1);
      const singing = moments.map((t) => choirAt(t, i).sings);
      expect(new Set(singing).size).toBe(2);
    }
    expect(moments.some((t) => choirAt(t, 0).sings !== choirAt(t, 1).sings)).toBe(true);
  });
});

describe('the kites', () => {
  it('sail from below the ground to above the sky', () => {
    for (const i of each(kites.count)) {
      expect(kiteAt(0, i).y).toBeGreaterThan(1.2);
      expect(kiteAt(1, i).y).toBeLessThan(-0.3);
      for (const t of moments) {
        expect(kiteAt(t, i).x).toBeGreaterThan(0);
        expect(kiteAt(t, i).x).toBeLessThan(1);
      }
    }
  });
});

describe('the parranda', () => {
  it('marches in line from off the left to off the right', () => {
    for (const i of each(parranda.count)) {
      expect(marcherAt(0, i, 1000, 100).x).toBeLessThanOrEqual(-100);
      expect(marcherAt(1, i, 1000, 100).x).toBeGreaterThanOrEqual(1100 - 1e-6);
      expect(marcherAt(0.5, i, 1000, 100).x - marcherAt(0.5, i + 1, 1000, 100).x).toBeCloseTo(100);
    }
    for (const t of moments) {
      expect(marcherAt(t, 0, 1000, 100).lift).toBeGreaterThanOrEqual(0);
      expect(marcherAt(t, 0, 1000, 100).lift).toBeLessThanOrEqual(1);
    }
  });
});
