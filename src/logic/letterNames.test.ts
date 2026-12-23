import { describe, expect, it } from 'vitest';
import { LETTER_NAMES, letterName, voiceSample, type Language } from './letterNames';
import { letterSet, nameLetters, type FixedLetterSet, type Letter } from './letters';

const LANGUAGES: readonly Language[] = ['es', 'en'];
const FIXED_SETS: readonly FixedLetterSet[] = ['all', 'vowels', 'homeRow', 'topRow', 'bottomRow'];

/** Every letter any set can hold: each fixed set and a name, with and without Ñ. */
function lettersInEverySet(): Letter[] {
  const all: Letter[] = [];
  for (const hasEnye of [false, true]) {
    for (const set of FIXED_SETS) {
      all.push(...letterSet(set, hasEnye));
    }
    const name = nameLetters('Iñaki Wyzeqv', hasEnye);
    if (name.kind === 'ok') {
      all.push(...name.letters);
    }
  }
  return [...new Set(all)];
}

describe('letter names', () => {
  it('names every letter in every set in both languages', () => {
    const letters = lettersInEverySet();
    expect(letters).toContain('Ñ');
    for (const language of LANGUAGES) {
      for (const letter of letters) {
        expect(letterName(letter, language).trim(), `${language} ${letter}`).not.toBe('');
      }
    }
  });

  it('never uses the bare letter as its name', () => {
    // A bare consonant could be read as a word or skipped; vowels in Spanish are their own names.
    for (const [letter, name] of Object.entries(LETTER_NAMES.en)) {
      expect(name.toUpperCase(), letter).not.toBe(letter);
    }
  });

  it('gives each letter its own name in each language', () => {
    for (const language of LANGUAGES) {
      const names = Object.values(LETTER_NAMES[language]);
      expect(new Set(names).size, language).toBe(names.length);
    }
  });

  it('follows Puerto Rican usage in Spanish', () => {
    expect(letterName('W', 'es')).toBe('doble u');
    expect(letterName('Y', 'es')).toBe('i griega');
    expect(letterName('B', 'es')).toBe('bé');
    expect(letterName('V', 'es')).toBe('ve');
    expect(letterName('Ñ', 'es')).toBe('eñe');
    expect(letterName('H', 'es')).toBe('hache');
    expect(letterName('J', 'es')).toBe('jota');
  });

  it('spells English names the way they sound', () => {
    expect(letterName('H', 'en')).toBe('aitch');
    expect(letterName('J', 'en')).toBe('jay');
    expect(letterName('B', 'en')).toBe('bee');
    // "ay" is said as "eye", the name of I (#118).
    expect(letterName('A', 'en')).toBe('eigh');
  });
});

describe('voiceSample', () => {
  it('says a few letter names, B and V among them', () => {
    expect(voiceSample('es')).toBe('a, bé, ce, cu, ve');
    expect(voiceSample('en')).toBe('eigh, bee, see, cue, vee');
  });
});
