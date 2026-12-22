import { describe, expect, it } from 'vitest';
import { WEATHER } from '../config';
import { rainDrops, type Drop } from './rain';

const AREA = { width: 800, height: 600, length: 30 };
const onScreen = (drops: readonly Drop[]) =>
  drops.filter((d) => d.x2 < AREA.width && d.x1 > 0 && d.y2 > 0 && d.y1 < AREA.height);

describe('rain', () => {
  it('draws each drop leaning down to the left, by the slant', () => {
    for (const d of rainDrops(AREA, 0.3)) {
      expect(d.y2 - d.y1).toBeCloseTo(AREA.length);
      expect(d.x1 - d.x2).toBeCloseTo(AREA.length * WEATHER.rain.slant);
    }
  });

  it('moves each drop along its own line as it falls, not straight down', () => {
    const before = rainDrops(AREA, 0.3);
    const after = rainDrops(AREA, 0.35);
    expect(after).toHaveLength(before.length);
    let moved = 0;
    before.forEach((b, i) => {
      const a = after[i];
      if (a === undefined) throw new Error('missing drop');
      const down = a.y1 - b.y1;
      if (down <= 0) return; // This one wrapped back to the top.
      moved += 1;
      expect(down).toBeGreaterThan(0);
      // Across by the slant for every bit down: the same direction it's drawn in.
      expect((b.x1 - a.x1) / down).toBeCloseTo(WEATHER.rain.slant);
    });
    expect(moved).toBeGreaterThan(before.length / 2);
  });

  it('keeps about the same number of drops on screen as they drift', () => {
    const counts = [0, 0.2, 0.4, 0.6, 0.8].map((f) => onScreen(rainDrops(AREA, f)).length);
    for (const count of counts) {
      expect(count).toBeGreaterThan(WEATHER.rain.drops * 0.75);
      expect(count).toBeLessThan(WEATHER.rain.drops * 1.25);
    }
  });

  it('covers the whole width, left half and right half alike', () => {
    const visible = onScreen(rainDrops(AREA, 0.5));
    const left = visible.filter((d) => d.x1 < AREA.width / 2).length;
    expect(left / visible.length).toBeGreaterThan(0.35);
    expect(left / visible.length).toBeLessThan(0.65);
  });

  it('holds still at the same time', () => {
    expect(rainDrops(AREA, 0)).toEqual(rainDrops(AREA, 0));
  });
});
