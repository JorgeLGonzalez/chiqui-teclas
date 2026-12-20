import { describe, expect, it } from 'vitest';
import { contrastRatio, luminance, mixColors, parseHex, toHex } from './color';

describe('colors', () => {
  it('reads and writes #rrggbb', () => {
    expect(parseHex('#87CEEB')).toEqual({ r: 135, g: 206, b: 235 });
    expect(toHex({ r: 135, g: 206, b: 235 })).toBe('#87ceeb');
    expect(() => parseHex('red')).toThrow(RangeError);
  });

  it('mixes two colors by a share, kept from 0 to 1', () => {
    expect(mixColors('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixColors('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixColors('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixColors('#102030', '#304050', 2)).toBe('#304050');
    expect(mixColors('#102030', '#304050', -1)).toBe('#102030');
  });

  it('gives WCAG luminance and contrast', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21);
    expect(contrastRatio('#87ceeb', '#87ceeb')).toBe(1);
    // A known pair: #767676 on white is just over 4.5:1.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});
