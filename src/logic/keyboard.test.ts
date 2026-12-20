import { describe, expect, it } from 'vitest';
import { keyboardRows, keyboardWidth } from './keyboard';
import { ALL_LETTERS } from './letters';

const keys = (hasEnye: boolean) => keyboardRows(hasEnye).flatMap((row) => row.keys);

describe('keyboardRows', () => {
  it('has every letter A to Z once, in QWERTY order, and no Ñ by default', () => {
    expect(keyboardRows(false).map((row) => row.keys.join(''))).toEqual(['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']);
    expect(new Set(keys(false)).size).toBe(26);
    expect(keys(false)).not.toContain('Ñ');
  });

  it('puts Ñ right after L on the Spanish layout, so every letter has a key', () => {
    expect(keyboardRows(true)[1]?.keys.join('')).toBe('ASDFGHJKLÑ');
    expect([...keys(true)].sort()).toEqual([...ALL_LETTERS].sort());
  });

  it('staggers the rows like a real keyboard', () => {
    expect(keyboardRows(true).map((row) => row.offset)).toEqual([0, 0.25, 0.75]);
    expect(keyboardWidth(keyboardRows(false))).toBe(10);
    expect(keyboardWidth(keyboardRows(true))).toBe(10.25);
  });
});
