import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STICKER_NAMES } from '../src/logic/stickers';
import { STICKER_PICTURES } from './stickers';

const dir = join(import.meta.dirname, '..', 'public', 'stickers');

describe('the sticker book’s stickers', () => {
  it('are the files in public/stickers/, as `npm run stickers` writes them', () => {
    for (const [name, draw] of Object.entries(STICKER_PICTURES)) {
      expect(readFileSync(join(dir, `${name}.svg`), 'utf8'), `${name}.svg: run npm run stickers`).toBe(draw().svg);
    }
    expect(readdirSync(dir).sort()).toEqual(Object.keys(STICKER_PICTURES).map((name) => `${name}.svg`).sort());
  });

  it('are the game’s stickers, in the book’s order', () => {
    expect(Object.keys(STICKER_PICTURES)).toEqual([...STICKER_NAMES]);
  });

  it('are pictures with a size and nothing but shapes', () => {
    for (const draw of Object.values(STICKER_PICTURES)) {
      const { svg, width, height } = draw();
      expect(width).toBeGreaterThan(50);
      expect(height).toBeGreaterThan(50);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[-\d. ]+">/);
      expect(svg).not.toMatch(/NaN|Infinity|<script|<image|href/);
    }
  });
});
