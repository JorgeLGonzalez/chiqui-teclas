import { describe, expect, it } from 'vitest';
import { GARDEN, WEATHER } from '../config';
import { coquiHop, coquiLook, coquiPerch, droopAt, gardenLayout, plantCenter, plantOrder, plantsAt } from './garden';

describe('plantsAt', () => {
  it('has one plant more at each level, in order, and all of them past the last', () => {
    expect(plantsAt(1).map((plant) => plant.name)).toEqual(['helecho']);
    expect(plantsAt(3).map((plant) => plant.name)).toEqual(['helecho', 'bromelia', 'amapola']);
    for (let level = 1; level <= GARDEN.plants.length; level += 1) {
      expect(plantsAt(level)).toHaveLength(level);
    }
    expect(plantsAt(GARDEN.plants.length + 5)).toEqual(GARDEN.plants);
  });

  it('refuses a level below 1 or not whole', () => {
    expect(() => plantsAt(0)).toThrow(RangeError);
    expect(() => plantsAt(1.5)).toThrow(RangeError);
  });
});

describe('gardenLayout', () => {
  it('takes a share of the play area, with the grass along its bottom and the plants standing in it', () => {
    const { band, grass, ground } = gardenLayout(1600, 1000, 800);
    expect(band).toBeCloseTo(800 * GARDEN.bandOfPlayHeight);
    expect(grass).toBeCloseTo(band * GARDEN.grassOfBand);
    expect(ground).toBeGreaterThan(800 - grass);
    expect(ground).toBeLessThan(800);
  });

  it('stays thin on a narrow screen', () => {
    expect(gardenLayout(400, 1000, 900).band).toBeCloseTo(400 * GARDEN.bandOfShorterSide);
  });

  it('refuses a size that is not positive', () => {
    expect(() => gardenLayout(0, 100, 100)).toThrow(RangeError);
    expect(() => gardenLayout(100, 100, Number.NaN)).toThrow(RangeError);
  });
});

describe('plantCenter', () => {
  const [first] = GARDEN.plants;

  it('stands a plant at its place across the screen', () => {
    expect(plantCenter(first, 100, 1000)).toBeCloseTo(first.x * 1000);
  });

  it('moves a plant in to show all of it, and centers one wider than the screen', () => {
    const edge = { ...first, x: 0.99 };
    expect(plantCenter(edge, 100, 1000)).toBe(950);
    expect(plantCenter({ ...first, x: 0 }, 100, 1000)).toBe(50);
    expect(plantCenter(edge, 1200, 1000)).toBe(500);
  });

  it('keeps every plant whole on a phone-sized screen', () => {
    for (const plant of GARDEN.plants) {
      const center = plantCenter(plant, 80, 375);
      expect(center - 40).toBeGreaterThanOrEqual(0);
      expect(center + 40).toBeLessThanOrEqual(375);
    }
  });
});

describe('droopAt', () => {
  it('droops more with each cloud, all the way when the sky is darkest', () => {
    expect(droopAt(0)).toBe(0);
    expect(droopAt(1)).toBeCloseTo(1 / WEATHER.darkestAtClouds);
    expect(droopAt(WEATHER.darkestAtClouds)).toBe(1);
    expect(droopAt(WEATHER.darkestAtClouds + 3)).toBe(1);
  });
});

describe('GARDEN', () => {
  it('has a plant for every row of the longest level table, each standing apart', () => {
    expect(GARDEN.plants.length).toBeGreaterThanOrEqual(8);
    const spots = GARDEN.plants.map((plant) => plant.x).sort((a, b) => a - b);
    for (let i = 1; i < spots.length; i += 1) {
      expect((spots[i] ?? 0) - (spots[i - 1] ?? 0)).toBeGreaterThanOrEqual(0.06);
    }
    expect(new Set(GARDEN.plants.map((plant) => plant.name)).size).toBe(GARDEN.plants.length);
  });
});

describe('plantOrder', () => {
  it('counts the plants from the left', () => {
    const fromLeft = [...GARDEN.plants].sort((a, b) => a.x - b.x);
    expect(fromLeft.map(plantOrder)).toEqual(fromLeft.map((_, i) => i));
  });
});

describe('coquiLook', () => {
  it('looks the way it hops while it hops across, unless it sings', () => {
    expect(coquiLook(false, 0, true)).toBe('coquiLooksSide');
    expect(coquiLook(false, 3, true)).toBe('coquiLooksSide');
    expect(coquiLook(true, 0, true)).toBe('coquiSings');
    expect(coquiLook(false, 0, false)).toBe('coqui');
  });

  it('sings while singing, whatever the weather', () => {
    expect(coquiLook(true, 0)).toBe('coquiSings');
    expect(coquiLook(true, 3)).toBe('coquiSings');
  });

  it('eats whatever else it does, and is pleased after, unless it sings', () => {
    expect(coquiLook(true, 3, true, 'eating')).toBe('coquiEats');
    expect(coquiLook(false, 3, true, 'yum')).toBe('coquiYum');
    expect(coquiLook(true, 0, false, 'yum')).toBe('coquiSings');
  });

  it('looks up while there are clouds, and smiles in the sun', () => {
    expect(coquiLook(false, 0)).toBe('coqui');
    expect(coquiLook(false, 1)).toBe('coquiLooksUp');
  });
});

describe('coquiPerch', () => {
  it('sits on the ground before the bromeliad grows, and up in it as it does', () => {
    expect(coquiPerch(500, 100, 0)).toBe(500);
    expect(coquiPerch(500, 100, 1)).toBeCloseTo(500 - 100 * GARDEN.coqui.perchOfBromelia);
    expect(coquiPerch(500, 100, 0.5)).toBeCloseTo(500 - 50 * GARDEN.coqui.perchOfBromelia);
    // A grow tween that overshoots doesn't lift it past the bromeliad.
    expect(coquiPerch(500, 100, 1.1)).toBe(coquiPerch(500, 100, 1));
  });
});

describe('coquiHop', () => {
  it('hops all the way to a letter that is near', () => {
    expect(coquiHop(0.5, 0.55, 0.15)).toBeCloseTo(0.55);
    expect(coquiHop(0.5, 0.5, 0.15)).toBe(0.5);
  });

  it('hops at most its reach toward a letter that is far, left or right', () => {
    expect(coquiHop(0.5, 0.9, 0.15)).toBeCloseTo(0.65);
    expect(coquiHop(0.5, 0.1, 0.15)).toBeCloseTo(0.35);
  });

  it('gets there over a few hops, and never leaves the screen', () => {
    let at = 0.1;
    const path = [];
    for (let i = 0; i < 8; i += 1) {
      at = coquiHop(at, 0.95, 0.15);
      path.push(at);
    }
    expect(path.at(-1)).toBeCloseTo(0.95);
    expect(coquiHop(0.05, -0.5, 0.15)).toBe(0);
    expect(coquiHop(0.95, 1.5, 0.15)).toBe(1);
  });
});
