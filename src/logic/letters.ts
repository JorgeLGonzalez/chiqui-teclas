/**
 * The letters the game uses, and the letter sets chosen in Setup (SPEC: Letter
 * sets). Pure: no Phaser, React or DOM.
 */

/** A to Z, in alphabetical order. */
const BASE_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

/** A letter the game can drop: A to Z, or Ñ. Always uppercase. */
export type Letter = (typeof BASE_LETTERS)[number] | 'Ñ';

const ENYE = 'Ñ' satisfies Letter;

/** Every letter, Ñ included, in Spanish alphabetical order (Ñ after N). */
export const ALL_LETTERS: readonly Letter[] = BASE_LETTERS.flatMap((letter): Letter[] =>
  letter === 'N' ? [letter, ENYE] : [letter],
);

const LETTER_LOOKUP: ReadonlySet<string> = new Set(ALL_LETTERS);

/** True if `value` is one of the game's letters, as one uppercase character. */
export function isLetter(value: string): value is Letter {
  return LETTER_LOOKUP.has(value);
}

/**
 * The letter a typed character stands for, or null if it isn't one: case
 * doesn't matter, accents are dropped (á gives A, ü gives U), and ñ gives Ñ.
 * Ñ is checked before accents are stripped, since Unicode splits it into N
 * plus a tilde. Characters outside A to Z and Ñ, even after stripping, give
 * null (such as 7, ß or ø).
 */
export function toLetter(char: string): Letter | null {
  // NFC first, so an ñ typed as n plus a combining tilde still counts as Ñ.
  const composed = char.normalize('NFC');
  if (composed === 'ñ' || composed === 'Ñ') {
    return ENYE;
  }
  const bare = composed.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return isLetter(bare) ? bare : null;
}

/** The letter sets with fixed contents. "My name" is built by `nameLetters()`. */
export type FixedLetterSet = 'all' | 'vowels' | 'homeRow' | 'topRow' | 'bottomRow';

/**
 * Each fixed set without Ñ. The rows are the same on US and Spanish QWERTY
 * keyboards apart from Ñ, and are listed left to right.
 */
const FIXED_SETS: Readonly<Record<FixedLetterSet, readonly Letter[]>> = {
  all: BASE_LETTERS,
  vowels: ['A', 'E', 'I', 'O', 'U'],
  homeRow: ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  topRow: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  bottomRow: ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
};

/**
 * The letters of a fixed set. With the "Keyboard has Ñ" toggle on, Ñ joins
 * "All letters" (after N) and the home row (after L, where it sits on a
 * Spanish keyboard).
 */
export function letterSet(set: FixedLetterSet, hasEnye: boolean): readonly Letter[] {
  if (!hasEnye) {
    return FIXED_SETS[set];
  }
  switch (set) {
    case 'all':
      return ALL_LETTERS;
    case 'homeRow':
      return [...FIXED_SETS.homeRow, ENYE];
    default:
      return FIXED_SETS[set];
  }
}

/** Why a name can't be a letter set. */
export type NameProblem = 'empty' | 'noLetters';

/** The "My name" set, or why the name can't make one. */
export type NameLetters =
  | { readonly kind: 'ok'; readonly letters: readonly Letter[] }
  | { readonly kind: 'rejected'; readonly problem: NameProblem };

/**
 * The "My name" set: the distinct letters in a name, in the order they first
 * appear. Accents are dropped (José gives J, O, S, E); spaces, digits and
 * other characters are ignored. With the "Keyboard has Ñ" toggle on, Ñ stays
 * Ñ; with it off, Ñ becomes N.
 *
 * Rejects a name that is empty or only spaces, and one with no letters in it.
 */
export function nameLetters(name: string, hasEnye: boolean): NameLetters {
  if (name.trim() === '') {
    return { kind: 'rejected', problem: 'empty' };
  }
  const letters = new Set<Letter>();
  // NFC first, so a letter and its combining accent are one character.
  for (const char of name.normalize('NFC')) {
    const letter = toLetter(char);
    if (letter !== null) {
      letters.add(letter === ENYE && !hasEnye ? 'N' : letter);
    }
  }
  if (letters.size === 0) {
    return { kind: 'rejected', problem: 'noLetters' };
  }
  return { kind: 'ok', letters: [...letters] };
}
