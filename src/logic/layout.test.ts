import { describe, expect, it } from 'vitest';
import { KEYBOARD_HINT_KEYS, KEYBOARD_HINT_SPACE, LETTER_SIZE, TAP_KEYBOARD, WEATHER } from '../config';
import { gardenLayout } from './garden';
import { keyboardRows } from './keyboard';
import { cheerBand, hudSpots, keyboardKind, keySizes, playLayout, type KeyboardKind } from './layout';
import { sunPlace } from './weather';

describe('playLayout', () => {
  it('sizes letters from the shorter side, in landscape and portrait alike', () => {
    expect(playLayout(1024, 768, 'hint').fontSize).toBeCloseTo(768 * LETTER_SIZE.ofShorterSide);
    expect(playLayout(768, 1024, 'hint').fontSize).toBeCloseTo(768 * LETTER_SIZE.ofShorterSide);
  });

  it('gives the whole height to play when the hint is off', () => {
    expect(playLayout(1024, 768, 'none')).toMatchObject({ playHeight: 768, hintHeight: 0, hintWidth: 0 });
  });

  it('ends the play area at the top of the hint', () => {
    for (const [w, h] of [
      [1024, 768],
      [768, 1024],
      [1366, 1024],
      [390, 844],
    ] as const) {
      const layout = playLayout(w, h, 'hint');
      expect(layout.playHeight + layout.hintHeight).toBeCloseTo(h);
      expect(layout.hintHeight).toBeGreaterThan(0);
      expect(layout.hintHeight).toBeLessThanOrEqual(h * KEYBOARD_HINT_SPACE.mostHeightShare + 1e-9);
      expect(layout.hintWidth).toBeCloseTo(layout.hintHeight * KEYBOARD_HINT_SPACE.aspect);
      expect(layout.hintWidth).toBeLessThanOrEqual(
        w * KEYBOARD_HINT_SPACE.mostWidthShare + 1e-9,
      );
    }
  });

  it('lands letters on the grass: a letter stands on it, it doesn’t sink through it', () => {
    for (const [w, h, keyboard] of [
      [1024, 768, 'hint'],
      [768, 1024, 'hint'],
      [1180, 820, 'tap'],
      [390, 844, 'tap'],
      [1440, 900, 'none'],
    ] as const) {
      const { playHeight, fallHeight, fontSize } = playLayout(w, h, keyboard);
      const grassTop = playHeight - gardenLayout(w, h, playHeight).grass;
      expect(fallHeight).toBeCloseTo(grassTop - fontSize * LETTER_SIZE.landsAboveGrassOfFontSize);
      expect(fallHeight).toBeLessThan(grassTop);
    }
  });

  it('never lands letters above the middle of a very short play area', () => {
    const { playHeight, fallHeight } = playLayout(2000, 200, 'none');
    expect(fallHeight).toBeGreaterThanOrEqual(playHeight / 2);
  });

  it('keeps the hint short on a wide, short screen', () => {
    expect(playLayout(1600, 600, 'hint').hintHeight).toBeCloseTo(600 * KEYBOARD_HINT_SPACE.mostHeightShare);
  });

  it('is the same in any unit', () => {
    const css = playLayout(1024, 768, 'hint');
    const device = playLayout(2048, 1536, 'hint');
    expect(device.playHeight).toBeCloseTo(css.playHeight * 2);
    expect(device.fontSize).toBeCloseTo(css.fontSize * 2);
    expect(device.letterWidth).toBeCloseTo(css.letterWidth);
  });

  it('keeps a letter no wider than the screen', () => {
    expect(playLayout(20, 1000, 'none').letterWidth).toBeLessThanOrEqual(1);
  });

  it('needs a positive size', () => {
    expect(() => playLayout(0, 768, 'hint')).toThrow(RangeError);
  });
});

describe('keyboardKind', () => {
  it('is the tap keyboard in tap mode, even with the hint off or a level with none', () => {
    expect(keyboardKind('on', true)).toBe('tap');
    expect(keyboardKind('off', true)).toBe('tap');
    expect(keyboardKind('on', true, 'none')).toBe('tap');
  });

  it('follows the hint setting out of tap mode', () => {
    expect(keyboardKind('on', false)).toBe('hint');
    expect(keyboardKind('always', false)).toBe('hint');
    expect(keyboardKind('off', false)).toBe('none');
  });

  it('keeps no space for a hint that a game’s starting level doesn’t show, unless it’s always lit', () => {
    expect(keyboardKind('on', false, 'none')).toBe('none');
    expect(keyboardKind('on', false, 'row')).toBe('hint');
    expect(keyboardKind('always', false, 'none')).toBe('hint');
  });
});

describe('the tap keyboard', () => {
  // iPads in CSS pixels, portrait and landscape: mini, 10.2", Air, 12.9" Pro.
  const iPads = [
    [744, 1133],
    [768, 1024],
    [820, 1180],
    [1024, 1366],
  ] as const;
  const screens: readonly (readonly [number, number])[] = iPads.flatMap(([w, h]) => [
    [w, h] as const,
    [h, w] as const,
  ]);

  it('has keys at least 56 CSS px tall on every iPad, either way up, with or without Ñ', () => {
    for (const [w, h] of screens) {
      for (const hasEnye of [false, true]) {
        const layout = playLayout(w, h, 'tap');
        const keys = keySizes(layout.hintWidth, layout.hintHeight, keyboardRows(hasEnye), 'tap');
        expect(keys.keyHeight, `${w}×${h}`).toBeGreaterThanOrEqual(TAP_KEYBOARD.minKeyHeightCss);
        // And at least as wide as tall: the screen's width goes to the keys.
        expect(keys.keyWidth, `${w}×${h}`).toBeGreaterThanOrEqual(keys.keyHeight - 1e-9);
      }
    }
  });

  it('is as wide as the screen allows, and bigger than the hint', () => {
    for (const [w, h] of screens) {
      const tap = playLayout(w, h, 'tap');
      const hint = playLayout(w, h, 'hint');
      expect(tap.hintWidth).toBeCloseTo(w * TAP_KEYBOARD.widthShare);
      expect(tap.hintHeight).toBeGreaterThanOrEqual(hint.hintHeight);
      expect(tap.playHeight + tap.hintHeight).toBeCloseTo(h);
    }
  });

  it('keeps most of the height for play', () => {
    for (const [w, h] of screens) {
      expect(playLayout(w, h, 'tap').hintHeight).toBeLessThanOrEqual(h * TAP_KEYBOARD.mostHeightShare + 1e-9);
    }
  });

  it('counts the 56 px floor in CSS pixels, at any pixel ratio', () => {
    // A short, wide window with tap mode On: the floor sets the height.
    const css = playLayout(1400, 560, 'tap');
    const device = playLayout(2800, 1120, 'tap', 2);
    expect(device.hintHeight).toBeCloseTo(css.hintHeight * 2);
    const keys = keySizes(device.hintWidth, device.hintHeight, keyboardRows(false), 'tap');
    expect(keys.keyHeight).toBeGreaterThanOrEqual(TAP_KEYBOARD.minKeyHeightCss * 2 - 1e-9);
  });

  it('never takes more than its hardest share of a very short screen', () => {
    const layout = playLayout(1000, 200, 'tap');
    expect(layout.hintHeight).toBeCloseTo(200 * TAP_KEYBOARD.hardestHeightShare);
    expect(layout.playHeight).toBeGreaterThan(0);
  });
});

describe('keySizes', () => {
  it('makes the hint’s keys square, with the same gap both ways', () => {
    const layout = playLayout(1024, 768, 'hint');
    const keys = keySizes(layout.hintWidth, layout.hintHeight, keyboardRows(false), 'hint');
    expect(keys.keyWidth).toBeCloseTo(keys.keyHeight);
    expect(keys.gapX).toBeCloseTo(keys.gapY);
    expect(keys.gapX).toBeCloseTo((keys.keyWidth + keys.gapX) * KEYBOARD_HINT_KEYS.gapShare);
  });
});

describe('cheerBand', () => {
  const screens: [number, number][] = [
    [1024, 768],
    [768, 1024],
    [1440, 900],
    [390, 844],
  ];
  const kinds: KeyboardKind[] = ['none', 'hint', 'tap'];

  it('runs from below the sun’s glow to the bottom of the play area', () => {
    for (const [width, height] of screens) {
      for (const kind of kinds) {
        const band = cheerBand(width, height, kind);
        const sun = sunPlace(width, height);
        const { playHeight } = playLayout(width, height, kind);
        expect(band.bottom).toBe(playHeight);
        expect(band.top).toBeGreaterThan(0);
        expect(band.top).toBeLessThan(band.bottom);
        if (band.top < playHeight / 2) {
          expect(band.top).toBeCloseTo(sun.y + sun.radius * WEATHER.sun.glowScale);
        }
      }
    }
  });

  it('starts at the play area’s middle when the glow reaches past it', () => {
    const band = cheerBand(1000, 260, 'tap');
    const { playHeight } = playLayout(1000, 260, 'tap');
    expect(band).toEqual({ top: playHeight / 2, bottom: playHeight });
  });
});

describe('hudSpots', () => {
  it.each([
    ['iPad landscape, hint', 1180, 820, 'hint', false],
    ['iPad portrait, hint, with Ñ', 820, 1180, 'hint', true],
    ['Mac, hint', 1440, 900, 'hint', false],
    ['iPad landscape, tap mode', 1180, 820, 'tap', false],
    ['phone, tap mode, with Ñ', 375, 812, 'tap', true],
  ] as const)('puts the score right of M and the level left of Z, in the bottom row: %s', (_what, w, h, kind, enye) => {
    const rows = keyboardRows(enye);
    const { score, level } = hudSpots(w, h, kind, rows);
    const { playHeight, hintWidth, hintHeight } = playLayout(w, h, kind);
    const { keyHeight, gapX, pitchX } = keySizes(hintWidth, hintHeight, rows, kind);
    // Below the play area, one key tall, in the keyboard's last row.
    for (const spot of [score, level]) {
      expect(spot.top).toBeGreaterThan(playHeight);
      expect(spot.top + spot.height).toBeLessThanOrEqual(h + 1e-9);
      expect(spot.height).toBeCloseTo(keyHeight);
      expect(spot.width).toBeGreaterThan(0);
    }
    // The score's spot is about 2 keys wide (a little more with Ñ), and the level's under one.
    expect(score.width / pitchX).toBeCloseTo((enye ? 2.5 : 2.25) - gapX / pitchX);
    expect(level.width / pitchX).toBeCloseTo(0.75 - gapX / pitchX);
    // They end where the widest row's keys end and begin where they begin, a gap from M and from Z.
    const keysWidth = (enye ? 10.25 : 10) * pitchX - gapX;
    expect(score.left + score.width - level.left).toBeCloseTo(keysWidth);
    expect(score.left - (level.left + 0.75 * pitchX + 7 * pitchX)).toBeCloseTo(0);
  });

  it('keeps the spots inside the screen', () => {
    for (const [w, h] of [
      [1024, 768],
      [390, 844],
      [2560, 1080],
    ] as const) {
      for (const kind of ['hint', 'tap'] as const) {
        const { score, level } = hudSpots(w, h, kind, keyboardRows(false));
        expect(level.left).toBeGreaterThanOrEqual(0);
        expect(score.left + score.width).toBeLessThanOrEqual(w + 1e-9);
      }
    }
  });
});
