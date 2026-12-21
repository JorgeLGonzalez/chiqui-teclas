/**
 * The sticker book (SPEC: Rewards, Sticker book): which stickers there are,
 * which one she earns next, and which moments in a game earn one.
 */
import { STICKERS } from '../config';

/** Every sticker, in the book's order, which is also the order she earns them. New ones go at the end. */
export const STICKER_NAMES = [
  'sol',
  'estrella',
  'corazon',
  'arcoiris',
  'mariposa',
  'coqui',
  'amapola',
  'pez',
  'tortuga',
  'mango',
  'pina',
  'luna',
  'chiringa',
  'concha',
  'globo',
  'piragua',
] as const;

export type StickerName = (typeof STICKER_NAMES)[number];

/** What earned a sticker: a level-up, a run of hits with no miss, or a new best score. */
export type StickerReason = 'level' | 'run' | 'best';

/** How many of each sticker she has; a sticker she doesn't have is missing. */
export type StickerCounts = Readonly<Partial<Record<StickerName, number>>>;

export function isStickerName(value: string): value is StickerName {
  return (STICKER_NAMES as readonly string[]).includes(value);
}

/**
 * The sticker she earns next: the first in the book's order of those she has
 * fewest of. So she fills the book in order, and once it's full each sticker
 * comes again, in order, as a second copy.
 */
export function nextSticker(counts: StickerCounts): StickerName {
  let next: StickerName = STICKER_NAMES[0];
  for (const name of STICKER_NAMES) {
    if ((counts[name] ?? 0) < (counts[next] ?? 0)) next = name;
  }
  return next;
}

/** Whether a run of this many hits in a row with no miss earns a sticker: every `STICKERS.runOf`. */
export function runEarnsSticker(run: number): boolean {
  return run > 0 && run % STICKERS.runOf === 0;
}

/** Whether a final score is a new best that earns a sticker: above the old best, and above 0. */
export function bestEarnsSticker(oldBest: number, score: number): boolean {
  return score > oldBest && score > 0;
}

/** How many different stickers she has. */
export function stickersCollected(counts: StickerCounts): number {
  return STICKER_NAMES.filter((name) => (counts[name] ?? 0) > 0).length;
}
