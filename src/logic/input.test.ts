import { describe, expect, it } from 'vitest';
import { matchLetter, normalizeKey, type KeyPress } from './input';

/** A plain key press with no modifiers and no repeat. */
function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra };
}

describe('normalizeKey', () => {
  it('gives the same uppercase letter for lowercase and Shift', () => {
    expect(normalizeKey(press('a'))).toEqual({ kind: 'letter', letter: 'A' });
    expect(normalizeKey(press('A'))).toEqual({ kind: 'letter', letter: 'A' });
    expect(normalizeKey(press('m'))).toEqual({ kind: 'letter', letter: 'M' });
  });

  it('ignores a repeat from a held key', () => {
    expect(normalizeKey(press('a', { repeat: true }))).toEqual({ kind: 'ignore' });
    expect(normalizeKey(press(' ', { repeat: true }))).toEqual({ kind: 'ignore' });
  });

  it('ignores keys pressed with Ctrl, Cmd or Alt', () => {
    expect(normalizeKey(press('c', { ctrlKey: true }))).toEqual({ kind: 'ignore' });
    expect(normalizeKey(press('r', { metaKey: true }))).toEqual({ kind: 'ignore' });
    expect(normalizeKey(press('a', { altKey: true }))).toEqual({ kind: 'ignore' });
    expect(normalizeKey(press(' ', { ctrlKey: true }))).toEqual({ kind: 'ignore' });
    expect(normalizeKey(press('Escape', { metaKey: true }))).toEqual({ kind: 'ignore' });
  });

  it('counts an accented vowel as the vowel', () => {
    expect(normalizeKey(press('á'))).toEqual({ kind: 'letter', letter: 'A' });
    expect(normalizeKey(press('É'))).toEqual({ kind: 'letter', letter: 'E' });
    expect(normalizeKey(press('ü'))).toEqual({ kind: 'letter', letter: 'U' });
    // a followed by a combining acute accent.
    expect(normalizeKey(press('a\u0301'))).toEqual({ kind: 'letter', letter: 'A' });
  });

  it('ignores the accent key on its own', () => {
    expect(normalizeKey(press('Dead'))).toEqual({ kind: 'ignore' });
  });

  it('gives Ñ for ñ, not N', () => {
    expect(normalizeKey(press('ñ'))).toEqual({ kind: 'letter', letter: 'Ñ' });
    expect(normalizeKey(press('Ñ'))).toEqual({ kind: 'letter', letter: 'Ñ' });
    expect(normalizeKey(press('n\u0303'))).toEqual({ kind: 'letter', letter: 'Ñ' });
  });

  it('gives Space and Esc as their own commands, not letters', () => {
    expect(normalizeKey(press(' '))).toEqual({ kind: 'space' });
    expect(normalizeKey(press('Escape'))).toEqual({ kind: 'escape' });
  });

  it('ignores keys that are not letters, Space or Esc', () => {
    const keys = ['Shift', 'CapsLock', 'Enter', 'Tab', 'Backspace', 'ArrowUp', 'F1', 'Unidentified', '1', '.', 'ß', ''];
    for (const key of keys) {
      expect(normalizeKey(press(key)), key).toEqual({ kind: 'ignore' });
    }
  });

  it('accepts a whole KeyboardEvent-shaped object', () => {
    const event = { ...press('b'), shiftKey: true, code: 'KeyB', isComposing: false };
    expect(normalizeKey(event)).toEqual({ kind: 'letter', letter: 'B' });
  });
});

describe('matchLetter', () => {
  const set = ['A', 'E', 'I', 'O', 'U'];

  it('is a hit when the letter is in the set and on screen', () => {
    expect(matchLetter('E', set, ['A', 'E'])).toBe('hit');
  });

  it('is a wrong key when the letter is in the set but not on screen', () => {
    expect(matchLetter('I', set, ['A', 'E'])).toBe('wrongKey');
  });

  it('is a wrong key when the letter is not in the set', () => {
    expect(matchLetter('B', set, ['A', 'B'])).toBe('wrongKey');
    expect(matchLetter('Ñ', set, [])).toBe('wrongKey');
  });

  it('is a wrong key when nothing is on screen', () => {
    expect(matchLetter('A', set, [])).toBe('wrongKey');
  });
});
