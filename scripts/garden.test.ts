import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GARDEN } from '../src/config';
import { PLANTS, type PlantName } from './garden';

const dir = join(import.meta.dirname, '..', 'public', 'garden');

describe('the garden’s plants', () => {
  it('are the files in public/garden/, as `npm run garden` writes them', () => {
    for (const name of Object.keys(PLANTS) as PlantName[]) {
      expect(readFileSync(join(dir, `${name}.svg`), 'utf8'), `${name}.svg: run npm run garden`).toBe(PLANTS[name]().svg);
    }
    expect(readdirSync(dir).sort()).toEqual(Object.keys(PLANTS).map((name) => `${name}.svg`).sort());
  });

  it('are the plants the config grows, in the same order', () => {
    expect(GARDEN.plants.map((plant) => plant.name)).toEqual(Object.keys(PLANTS));
  });

  it('are pictures with a size and nothing but shapes', () => {
    for (const name of Object.keys(PLANTS) as PlantName[]) {
      const { svg, width, height } = PLANTS[name]();
      expect(width).toBeGreaterThan(50);
      expect(height).toBeGreaterThan(50);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[-\d. ]+">/);
      expect(svg).not.toMatch(/NaN|Infinity|<script|<image|href/);
    }
  });
});
