/**
 * What the voice says for each letter (SPEC: Audio, Spoken letters). The voice
 * speaks the letter's name, never the bare letter, so text-to-speech doesn't
 * read "A" as the English word "a".
 *
 * This is the one place to correct a name. The Spanish names follow Puerto
 * Rican (Latin American) usage. The English names are spelled the way they
 * sound, for text-to-speech, not the way a dictionary spells them.
 */
import type { Letter } from './letters';

/** The game's languages: Spanish (the default) and English. */
export type Language = 'es' | 'en';

export const LETTER_NAMES: Readonly<Record<Language, Readonly<Record<Letter, string>>>> = {
  es: {
    A: 'a',
    // The accent makes voices say the Spanish name, not the English "bee".
    B: 'bé',
    C: 'ce',
    D: 'de',
    E: 'e',
    F: 'efe',
    G: 'ge',
    H: 'hache',
    I: 'i',
    J: 'jota',
    K: 'ka',
    L: 'ele',
    M: 'eme',
    N: 'ene',
    Ñ: 'eñe',
    O: 'o',
    P: 'pe',
    Q: 'cu',
    R: 'erre',
    S: 'ese',
    T: 'te',
    U: 'u',
    V: 've',
    W: 'doble u',
    X: 'equis',
    Y: 'i griega',
    Z: 'zeta',
  },
  en: {
    // Not "ay", which the Mac's Samantha reads as "aye", the same as I; nor a
    // bare "A", which she reads as "capital A" (#118).
    A: 'eigh',
    B: 'bee',
    C: 'see',
    D: 'dee',
    E: 'ee',
    F: 'ef',
    G: 'gee',
    H: 'aitch',
    I: 'eye',
    J: 'jay',
    K: 'kay',
    L: 'el',
    M: 'em',
    N: 'en',
    Ñ: 'enye',
    O: 'oh',
    P: 'pee',
    Q: 'cue',
    R: 'ar',
    S: 'ess',
    T: 'tee',
    U: 'you',
    V: 'vee',
    W: 'double you',
    X: 'ex',
    Y: 'why',
    Z: 'zee',
  },
};

/** The name the voice says for a letter in a language. */
export function letterName(letter: Letter, language: Language): string {
  return LETTER_NAMES[language][letter];
}

/** The letters Setup's "Probar" says, chosen for the names voices get wrong most (B and V). */
export const VOICE_SAMPLE_LETTERS: readonly Letter[] = ['A', 'B', 'C', 'Q', 'V'];

/** What "Probar" says: a few letter names, such as "a, bé, ce, cu, ve". */
export function voiceSample(language: Language): string {
  return VOICE_SAMPLE_LETTERS.map((letter) => letterName(letter, language)).join(', ');
}
