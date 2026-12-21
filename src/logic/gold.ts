/**
 * Gold keys (SPEC: Rewards, Gold keys): which letters she has caught often
 * enough for their keys to turn gold, from the count of catches per letter
 * kept on this device.
 */
import { GOLD } from '../config';
import { ALL_LETTERS, type Letter } from './letters';

/** How many times each letter has been caught on this device; a letter never caught is missing. */
export type CatchCounts = Readonly<Partial<Record<Letter, number>>>;

/** Whether a letter's key is gold. */
export function isGold(counts: CatchCounts, letter: Letter): boolean {
  return (counts[letter] ?? 0) >= GOLD.catches;
}

/** The letters whose keys are gold, in Spanish alphabetical order (Ñ after N). */
export function goldLetters(counts: CatchCounts): Letter[] {
  return ALL_LETTERS.filter((letter) => isGold(counts, letter));
}

/** The counts after one more catch of `letter`. */
export function caught(counts: CatchCounts, letter: Letter): CatchCounts {
  return { ...counts, [letter]: (counts[letter] ?? 0) + 1 };
}

/** Whether one more catch of `letter`, after `before`, turns its key gold: the catch that reaches `GOLD.catches`. */
export function turnedGold(before: CatchCounts, letter: Letter): boolean {
  return (before[letter] ?? 0) === GOLD.catches - 1;
}
