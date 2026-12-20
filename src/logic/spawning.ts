/**
 * Where and which letter appears next (SPEC: Mechanics, Spawning).
 * Pure: no Phaser, React or DOM. All randomness comes from the `Random` passed in.
 */
import type { Random } from './random';

/** What a spawn decision gives: a value to use now, or "wait" and try again later. */
export type SpawnChoice<T> = { readonly kind: 'ready'; readonly value: T } | { readonly kind: 'wait' };

const WAIT = { kind: 'wait' } as const;

function ready<T>(value: T): SpawnChoice<T> {
  return { kind: 'ready', value };
}

/**
 * Picks the next letter from the active set, never one already on screen.
 * Waits when every letter in the set is on screen, so a small set (a short
 * name) waits for a letter to clear instead of getting stuck.
 *
 * @param activeSet the letters this game uses; must not be empty
 * @param onScreen the letters falling now
 */
export function nextLetter<T extends string>(
  random: Random,
  activeSet: readonly T[],
  onScreen: readonly T[],
): SpawnChoice<T> {
  if (activeSet.length === 0) {
    throw new RangeError('nextLetter() needs a non-empty letter set');
  }
  const taken = new Set(onScreen);
  const free = [...new Set(activeSet)].filter((letter) => !taken.has(letter));
  return free.length === 0 ? WAIT : ready(random.pick(free));
}

/**
 * Picks a horizontal spot for a new letter, as the fraction of the play
 * area's width where the letter's center goes. The new letter keeps the whole
 * letter inside the play area and never shares horizontal space with a letter
 * on screen, so letters falling at different speeds never overlap. Letters may
 * touch edge to edge. Every free spot is equally likely.
 *
 * Waits when no spot is free.
 *
 * @param onScreenX the centers of the letters on screen, as fractions of the width
 * @param letterWidth one letter's width as a fraction of the play area's width,
 *   in (0, 1]; add any spacing you want between letters to it
 */
export function pickSpot(random: Random, onScreenX: readonly number[], letterWidth: number): SpawnChoice<number> {
  if (!(letterWidth > 0 && letterWidth <= 1)) {
    throw new RangeError(`pickSpot() needs a letter width in (0, 1], got ${letterWidth}`);
  }

  // Centers that keep the letter inside the play area.
  let free: [number, number][] = [[letterWidth / 2, 1 - letterWidth / 2]];

  // A letter centered at x blocks every center closer than one letter width.
  for (const x of onScreenX) {
    const blockStart = x - letterWidth;
    const blockEnd = x + letterWidth;
    free = free.flatMap(([start, end]): [number, number][] => {
      if (blockEnd <= start || blockStart >= end) {
        return [[start, end]];
      }
      const pieces: [number, number][] = [];
      if (blockStart >= start) {
        pieces.push([start, blockStart]);
      }
      if (blockEnd <= end) {
        pieces.push([blockEnd, end]);
      }
      return pieces;
    });
  }

  if (free.length === 0) {
    return WAIT;
  }

  const total = free.reduce((sum, [start, end]) => sum + (end - start), 0);
  if (total === 0) {
    // Only single points are free, such as a letter as wide as the play area.
    const [point] = random.pick(free);
    return ready(point);
  }

  // Pick a distance along the free stretches laid end to end, then map it back.
  let distance = random.float(0, total);
  for (const [start, end] of free) {
    const length = end - start;
    if (distance < length) {
      return ready(start + distance);
    }
    distance -= length;
  }
  // Only reached through floating-point rounding: use the end of the last stretch.
  const last = free.at(-1);
  return last === undefined ? WAIT : ready(last[1]);
}

/**
 * Picks a color for a new letter from the palette, never one a letter on
 * screen already has, so letters side by side never look alike. If every
 * color is on screen, any color will do.
 *
 * @param palette the colors to choose from; must not be empty
 * @param onScreen the colors of the letters falling now
 */
export function pickColor<T extends string>(random: Random, palette: readonly T[], onScreen: readonly T[]): T {
  if (palette.length === 0) {
    throw new RangeError('pickColor() needs a non-empty palette');
  }
  const taken = new Set(onScreen);
  const free = palette.filter((color) => !taken.has(color));
  return random.pick(free.length > 0 ? free : palette);
}
