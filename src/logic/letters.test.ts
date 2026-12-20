import { describe, expect, it } from 'vitest';
import { ALL_LETTERS, isLetter, letterSet, nameLetters, toLetter, type Letter, type NameLetters } from './letters';

function letters(result: NameLetters): readonly Letter[] {
  if (result.kind !== 'ok') {
    throw new Error(`Expected letters, got "${result.problem}"`);
  }
  return result.letters;
}

describe('ALL_LETTERS', () => {
  it('has A to Z and Ñ, with Ñ after N', () => {
    expect(ALL_LETTERS.join('')).toBe('ABCDEFGHIJKLMNÑOPQRSTUVWXYZ');
  });
});

describe('isLetter', () => {
  it('accepts uppercase letters and Ñ', () => {
    expect(isLetter('A')).toBe(true);
    expect(isLetter('Ñ')).toBe(true);
  });

  it('rejects lowercase, accented, multi-character and non-letter values', () => {
    for (const value of ['a', 'ñ', 'Á', 'AB', '', '1', ' ']) {
      expect(isLetter(value), value).toBe(false);
    }
  });
});

describe('toLetter', () => {
  it('uppercases', () => {
    expect(toLetter('a')).toBe('A');
    expect(toLetter('Z')).toBe('Z');
  });

  it('drops accents', () => {
    expect(toLetter('á')).toBe('A');
    expect(toLetter('É')).toBe('E');
    expect(toLetter('ü')).toBe('U');
    expect(toLetter('ò')).toBe('O');
  });

  it('keeps Ñ instead of splitting it into N', () => {
    expect(toLetter('ñ')).toBe('Ñ');
    expect(toLetter('Ñ')).toBe('Ñ');
    // n followed by a combining tilde, as some keyboards and pastes produce it.
    expect(toLetter('n\u0303')).toBe('Ñ');
    expect(toLetter('N\u0303')).toBe('Ñ');
  });

  it('gives null for anything that is not a letter', () => {
    for (const char of ['1', ' ', '.', '´', '¨', 'ß', 'ø', '😀', 'ab']) {
      expect(toLetter(char), char).toBeNull();
    }
  });
});

describe('letterSet', () => {
  it('has every letter but Ñ in "All letters" with the toggle off', () => {
    expect(letterSet('all', false).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  });

  it('adds Ñ after N to "All letters" with the toggle on', () => {
    expect(letterSet('all', true).join('')).toBe('ABCDEFGHIJKLMNÑOPQRSTUVWXYZ');
  });

  it('has the vowels, with or without the toggle', () => {
    expect(letterSet('vowels', false)).toEqual(['A', 'E', 'I', 'O', 'U']);
    expect(letterSet('vowels', true)).toEqual(['A', 'E', 'I', 'O', 'U']);
  });

  it('has the home row, and adds Ñ after L with the toggle on', () => {
    expect(letterSet('homeRow', false).join('')).toBe('ASDFGHJKL');
    expect(letterSet('homeRow', true).join('')).toBe('ASDFGHJKLÑ');
  });

  it('has the top and bottom rows, with or without the toggle', () => {
    for (const hasEnye of [false, true]) {
      expect(letterSet('topRow', hasEnye).join('')).toBe('QWERTYUIOP');
      expect(letterSet('bottomRow', hasEnye).join('')).toBe('ZXCVBNM');
    }
  });

  it('covers every letter exactly once across the three rows', () => {
    const rows = [...letterSet('topRow', true), ...letterSet('homeRow', true), ...letterSet('bottomRow', true)];
    expect([...rows].sort()).toEqual([...letterSet('all', true)].sort());
  });
});

describe('nameLetters', () => {
  it('gives the distinct letters in the order they first appear', () => {
    expect(letters(nameLetters('Ana', false))).toEqual(['A', 'N']);
    expect(letters(nameLetters('Mateo', false))).toEqual(['M', 'A', 'T', 'E', 'O']);
    expect(letters(nameLetters('ABBA', false))).toEqual(['A', 'B']);
  });

  it('treats upper and lower case as the same letter', () => {
    expect(letters(nameLetters('aAa', false))).toEqual(['A']);
  });

  it('drops accents', () => {
    expect(letters(nameLetters('José', false))).toEqual(['J', 'O', 'S', 'E']);
    expect(letters(nameLetters('Raúl', false))).toEqual(['R', 'A', 'U', 'L']);
  });

  it('counts a letter and its accented form once', () => {
    expect(letters(nameLetters('Inés Ibáñez', true))).toEqual(['I', 'N', 'E', 'S', 'B', 'A', 'Ñ', 'Z']);
  });

  it('ignores spaces and other characters', () => {
    expect(letters(nameLetters('  Ana-Sofía 2!  ', false))).toEqual(['A', 'N', 'S', 'O', 'F', 'I']);
  });

  it('keeps Ñ with the toggle on', () => {
    expect(letters(nameLetters('Iñaki', true))).toEqual(['I', 'Ñ', 'A', 'K']);
    expect(letters(nameLetters('Nuñez', true))).toEqual(['N', 'U', 'Ñ', 'E', 'Z']);
  });

  it('uses N for Ñ with the toggle off, and counts it once', () => {
    expect(letters(nameLetters('Iñaki', false))).toEqual(['I', 'N', 'A', 'K']);
    expect(letters(nameLetters('Nuñez', false))).toEqual(['N', 'U', 'E', 'Z']);
  });

  it('reads an ñ typed as n plus a combining tilde as Ñ', () => {
    expect(letters(nameLetters('Pen\u0303a', true))).toEqual(['P', 'E', 'Ñ', 'A']);
  });

  it('rejects an empty name', () => {
    expect(nameLetters('', false)).toEqual({ kind: 'rejected', problem: 'empty' });
    expect(nameLetters('   ', true)).toEqual({ kind: 'rejected', problem: 'empty' });
  });

  it('rejects a name with no letters', () => {
    expect(nameLetters('123', false)).toEqual({ kind: 'rejected', problem: 'noLetters' });
    expect(nameLetters('-- ! --', true)).toEqual({ kind: 'rejected', problem: 'noLetters' });
  });
});
