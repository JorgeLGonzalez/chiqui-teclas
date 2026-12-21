import { describe, expect, it } from 'vitest';
import { STICKERS } from '../config';
import {
  bestEarnsSticker,
  isStickerName,
  nextSticker,
  runEarnsSticker,
  STICKER_NAMES,
  stickersCollected,
  type StickerCounts,
} from './stickers';

describe('stickers', () => {
  it('has a book of different stickers', () => {
    expect(STICKER_NAMES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(STICKER_NAMES).size).toBe(STICKER_NAMES.length);
    expect(isStickerName('coqui')).toBe(true);
    expect(isStickerName('dragon')).toBe(false);
  });

  it('gives them in the book’s order, then a second of each in the same order', () => {
    let counts: StickerCounts = {};
    const earned: string[] = [];
    for (let i = 0; i < STICKER_NAMES.length + 3; i += 1) {
      const next = nextSticker(counts);
      earned.push(next);
      counts = { ...counts, [next]: (counts[next] ?? 0) + 1 };
    }
    expect(earned).toEqual([...STICKER_NAMES, ...STICKER_NAMES.slice(0, 3)]);
    expect(stickersCollected(counts)).toBe(STICKER_NAMES.length);
  });

  it('fills a gap first, as when the book grows', () => {
    expect(nextSticker({ sol: 2, estrella: 1, corazon: 1 })).toBe('arcoiris');
    expect(stickersCollected({ sol: 2, estrella: 1 })).toBe(2);
  });

  it('earns one every run of hits with no miss', () => {
    expect(runEarnsSticker(0)).toBe(false);
    expect(runEarnsSticker(STICKERS.runOf - 1)).toBe(false);
    expect(runEarnsSticker(STICKERS.runOf)).toBe(true);
    expect(runEarnsSticker(STICKERS.runOf + 1)).toBe(false);
    expect(runEarnsSticker(STICKERS.runOf * 2)).toBe(true);
  });

  it('earns one for a new best score above 0', () => {
    expect(bestEarnsSticker(10, 11)).toBe(true);
    expect(bestEarnsSticker(10, 10)).toBe(false);
    expect(bestEarnsSticker(10, 3)).toBe(false);
    expect(bestEarnsSticker(0, 0)).toBe(false);
    expect(bestEarnsSticker(0, 1)).toBe(true);
  });
});
