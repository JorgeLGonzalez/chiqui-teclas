import { describe, expect, it } from 'vitest';
import { GARDEN, WEATHER } from '../config';
import { droopAt, gardenLayout, plantCenter, plantsAt } from './garden';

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
