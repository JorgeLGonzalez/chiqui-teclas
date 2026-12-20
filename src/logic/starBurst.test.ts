import { describe, expect, it } from 'vitest';
import { burstCenter, type KeepOut } from './starBurst';

const W = 1000;
const H = 600;
const REACH = 100;

describe('burstCenter', () => {
  it('stays where the letter was when the ring fits', () => {
    expect(burstCenter({ x: 500, y: 300 }, REACH, W, H, [])).toEqual({ x: 500, y: 300 });
  });

  it('moves in from the edges so every star stays on screen', () => {
    expect(burstCenter({ x: 10, y: 5 }, REACH, W, H, [])).toEqual({ x: 100, y: 100 });
    expect(burstCenter({ x: 990, y: 595 }, REACH, W, H, [])).toEqual({ x: 900, y: 500 });
  });

  it('uses the middle on an axis too small for the ring', () => {
    expect(burstCenter({ x: 10, y: 50 }, REACH, 150, H, [])).toEqual({ x: 75, y: 100 });
  });

  it('keeps the ring out of the sun', () => {
    const sun: KeepOut = { x: 800, y: 120, radius: 80 };
    const center = burstCenter({ x: 760, y: 200 }, REACH, W, H, [sun]);
    expect(Math.hypot(center.x - sun.x, center.y - sun.y)).toBeCloseTo(sun.radius + REACH);
  });

  it('keeps out of every circle, and on screen, when they sit together in a corner', () => {
    const keepOut: KeepOut[] = [
      { x: 800, y: 120, radius: 80 },
      { x: 950, y: 50, radius: 50 },
    ];
    for (const at of [
      { x: 990, y: 10 },
      { x: 800, y: 120 },
      { x: 900, y: 100 },
    ]) {
      const center = burstCenter(at, REACH, W, H, keepOut);
      for (const circle of keepOut) {
        expect(Math.hypot(center.x - circle.x, center.y - circle.y)).toBeGreaterThanOrEqual(circle.radius + REACH - 1e-9);
      }
      expect(center.x).toBeGreaterThanOrEqual(REACH);
      expect(center.x).toBeLessThanOrEqual(W - REACH);
      expect(center.y).toBeGreaterThanOrEqual(REACH);
      expect(center.y).toBeLessThanOrEqual(H - REACH);
    }
  });
});
