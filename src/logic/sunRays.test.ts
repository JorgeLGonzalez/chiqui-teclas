import { describe, expect, it } from 'vitest';
import { WEATHER } from '../config';
import { RESTING, sunRays, sunSpecks } from './sunRays';

const { rays, specks } = WEATHER.sun;
const longest = (list: ReturnType<typeof sunRays>) => Math.max(...list.map((ray) => ray.outer));
const angles = (list: ReturnType<typeof sunRays>) => list.map((ray) => ray.angle);

describe('sunRays', () => {
  it('spreads the rays evenly round the sun, long and short in turn, in the sun’s color', () => {
    const at = sunRays(0, 0, RESTING);
    expect(at).toHaveLength(rays.count);
    expect(at[0]?.outer).toBeCloseTo(rays.from + rays.longLength);
    expect(at[1]?.outer).toBeCloseTo(rays.from + rays.shortLength);
    expect(new Set(at.map((ray) => ray.color))).toEqual(new Set([rays.color]));
  });

  it('pulses: the long rays reach out as the short ones draw in', () => {
    const [long, short] = sunRays(rays.pulseMs / 4, 0, RESTING);
    expect(long?.outer).toBeGreaterThan(rays.from + rays.longLength);
    expect(short?.outer).toBeLessThan(rays.from + rays.shortLength);
  });

  it('stretches at a hit, and is back where it was after', () => {
    expect(longest(sunRays(0, 0, { ...RESTING, stretch: 0.5 }))).toBeGreaterThan(longest(sunRays(0, 0, RESTING)));
    expect(longest(sunRays(0, 0, { ...RESTING, stretch: 1 }))).toBeCloseTo(longest(sunRays(0, 0, RESTING)));
  });

  it.each(['spin', 'celebrate'] as const)('ends its %s looking as it started', (move) => {
    const before = sunRays(0, 0, RESTING);
    const middle = sunRays(0, 0, { ...RESTING, [move]: 0.4 });
    const after = sunRays(0, 0, { ...RESTING, [move]: 1 });
    expect(middle[0]?.angle).not.toBeCloseTo(before[0]?.angle ?? 0);
    after.forEach((ray, i) => {
      const turns = (ray.angle - (before[i]?.angle ?? 0)) / (Math.PI * 2);
      // The rays repeat every second one, so this many turns lands ray on like ray.
      expect((turns * rays.count) / 2).toBeCloseTo(Math.round((turns * rays.count) / 2));
      expect(ray.outer).toBeCloseTo(before[i]?.outer ?? 0);
      expect(ray.color).toBe(before[i]?.color);
    });
  });

  it('grows in rainbow colors in the middle of a level-up’s celebration', () => {
    const at = sunRays(0, 0, { ...RESTING, celebrate: 0.5 });
    expect(at.slice(0, rays.rainbow.length).map((ray) => ray.color)).toEqual([...rays.rainbow]);
    expect(longest(at)).toBeGreaterThan(longest(sunRays(0, 0, RESTING)));
  });

  it('has shorter rays under the clouds', () => {
    expect(longest(sunRays(0, 1, RESTING))).toBeLessThan(longest(sunRays(0, 0, RESTING)));
  });

  it('with reduced motion only changes colors', () => {
    const rest = sunRays(0, 0, RESTING, true);
    const all = sunRays(777, 0, { stretch: 0.5, spin: 0.5, celebrate: 0.5 }, true);
    expect(angles(all)).toEqual(angles(rest));
    expect(all.map((ray) => ray.outer)).toEqual(rest.map((ray) => ray.outer));
    expect(all[0]?.color).toBe(rays.rainbow[0]);
  });
});

describe('sunSpecks', () => {
  it('drift out from the sun, fading, and not at all under the darkest sky or with reduced motion', () => {
    for (const speck of sunSpecks(1234, 0)) {
      expect(speck.distance).toBeGreaterThanOrEqual(specks.from);
      expect(speck.distance).toBeLessThanOrEqual(specks.to);
      expect(speck.alpha).toBeLessThanOrEqual(specks.alpha);
    }
    expect(sunSpecks(1234, 1).every((speck) => speck.alpha === 0)).toBe(true);
    expect(sunSpecks(1234, 0, true)).toEqual([]);
  });
});
