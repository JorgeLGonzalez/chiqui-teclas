import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GARDEN } from '../src/config';
import { COQUI, PICTURES, PLANTS } from './garden';

const dir = join(import.meta.dirname, '..', 'public', 'garden');

describe('the garden’s plants', () => {
  it('and the coquí are the files in public/garden/, as `npm run garden` writes them', () => {
    for (const [name, draw] of Object.entries(PICTURES)) {
      expect(readFileSync(join(dir, `${name}.svg`), 'utf8'), `${name}.svg: run npm run garden`).toBe(draw().svg);
    }
    expect(readdirSync(dir).sort()).toEqual(Object.keys(PICTURES).map((name) => `${name}.svg`).sort());
  });

  it('come with a coquí in each of its looks, all the same size so it can swap them', () => {
    const sizes = Object.values(COQUI).map((draw) => {
      const { width, height } = draw();
      return `${width} by ${height}`;
    });
    expect(Object.keys(COQUI).sort()).toEqual(['coqui', 'coquiEats', 'coquiLooksSide', 'coquiLooksUp', 'coquiSings', 'coquiYum']);
    expect(new Set(sizes).size).toBe(1);
  });

  it('are the plants the config grows, in the same order', () => {
    expect(GARDEN.plants.map((plant) => plant.name)).toEqual(Object.keys(PLANTS));
  });

  it('are pictures with a size and nothing but shapes', () => {
    for (const draw of Object.values(PICTURES)) {
      const { svg, width, height } = draw();
      expect(width).toBeGreaterThan(50);
      expect(height).toBeGreaterThan(50);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[-\d. ]+">/);
      expect(svg).not.toMatch(/NaN|Infinity|<script|<image|href/);
    }
  });
});
