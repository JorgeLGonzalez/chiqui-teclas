import { describe, expect, it } from 'vitest';
import { KEYBOARD_HINT_SPACE, LETTER_SIZE } from '../config';
import { playLayout } from './layout';

describe('playLayout', () => {
  it('sizes letters from the shorter side, in landscape and portrait alike', () => {
    expect(playLayout(1024, 768, true).fontSize).toBeCloseTo(768 * LETTER_SIZE.ofShorterSide);
    expect(playLayout(768, 1024, true).fontSize).toBeCloseTo(768 * LETTER_SIZE.ofShorterSide);
  });

  it('gives the whole height to play when the hint is off', () => {
    expect(playLayout(1024, 768, false)).toMatchObject({ playHeight: 768, hintHeight: 0, hintWidth: 0 });
  });

  it('ends the play area at the top of the hint', () => {
    for (const [w, h] of [
      [1024, 768],
      [768, 1024],
      [1366, 1024],
      [390, 844],
    ] as const) {
      const layout = playLayout(w, h, true);
      expect(layout.playHeight + layout.hintHeight).toBeCloseTo(h);
      expect(layout.hintHeight).toBeGreaterThan(0);
      expect(layout.hintHeight).toBeLessThanOrEqual(h * KEYBOARD_HINT_SPACE.mostHeightShare + 1e-9);
      expect(layout.hintWidth).toBeCloseTo(layout.hintHeight * KEYBOARD_HINT_SPACE.aspect);
      expect(layout.hintWidth).toBeLessThanOrEqual(
        w * KEYBOARD_HINT_SPACE.mostWidthShare + 1e-9,
      );
    }
  });

  it('keeps the hint short on a wide, short screen', () => {
    expect(playLayout(1600, 600, true).hintHeight).toBeCloseTo(600 * KEYBOARD_HINT_SPACE.mostHeightShare);
  });

  it('is the same in any unit', () => {
    const css = playLayout(1024, 768, true);
    const device = playLayout(2048, 1536, true);
    expect(device.playHeight).toBeCloseTo(css.playHeight * 2);
    expect(device.fontSize).toBeCloseTo(css.fontSize * 2);
    expect(device.letterWidth).toBeCloseTo(css.letterWidth);
  });

  it('keeps a letter no wider than the screen', () => {
    expect(playLayout(20, 1000, false).letterWidth).toBeLessThanOrEqual(1);
  });

  it('needs a positive size', () => {
    expect(() => playLayout(0, 768, true)).toThrow(RangeError);
  });
});
