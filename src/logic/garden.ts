import { GARDEN, WEATHER } from '../config';

/** A plant of the garden, as `GARDEN.plants` lists it. */
export type GardenPlant = (typeof GARDEN.plants)[number];
export type PlantName = GardenPlant['name'];

/**
 * The plants a garden has at a level (SPEC: Rewards, Garden): the first
 * `level` of `GARDEN.plants`, and all of them past the last.
 */
export function plantsAt(level: number): readonly GardenPlant[] {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`plantsAt() needs a level of 1 or more, got ${level}`);
  }
  return GARDEN.plants.slice(0, level);
}

/** A plant's place in the full garden, counted from the left, so neighbors can be told apart. */
export function plantOrder(plant: GardenPlant): number {
  return GARDEN.plants.filter((other) => other.x < plant.x).length;
}

/** Where the garden goes, in the same units as the sizes it was given. */
export interface GardenLayout {
  /** The band's height: plants are sized from it. */
  readonly band: number;
  /** The grass's height, along the bottom of the play area. */
  readonly grass: number;
  /** Where the plants stand: a little way down into the grass. */
  readonly ground: number;
}

/** The garden's place at the bottom of a play area this size, on a screen this size. */
export function gardenLayout(width: number, height: number, playHeight: number): GardenLayout {
  if (!(width > 0 && height > 0 && playHeight > 0)) {
    throw new RangeError(`gardenLayout() needs positive sizes, got ${width}, ${height} and ${playHeight}`);
  }
  const band = Math.min(playHeight * GARDEN.bandOfPlayHeight, Math.min(width, height) * GARDEN.bandOfShorterSide);
  const grass = band * GARDEN.grassOfBand;
  return { band, grass, ground: playHeight - grass * GARDEN.plantedInGrass };
}

/**
 * Where a plant of this width stands across a screen this wide: at its
 * `x`, moved in just enough to show the whole plant (centered when it's
 * wider than the screen).
 */
export function plantCenter(plant: { readonly x: number }, plantWidth: number, width: number): number {
  const half = plantWidth / 2;
  if (half * 2 >= width) return width / 2;
  return Math.min(Math.max(plant.x * width, half), width - half);
}

/** How far the plants droop under this many clouds, from 0 (sunny) to 1, as the sky dims. */
export function droopAt(clouds: number): number {
  return Math.min(Math.max(clouds, 0) / WEATHER.darkestAtClouds, 1);
}

/**
 * How the coquí looks: sitting, looking up at the clouds, looking the way
 * it's hopping (drawn looking right; the scene mirrors it for left), or
 * singing (SPEC: Rewards, Coquí); or eating a letter, and pleased with it
 * (Fancy hits).
 */
export type CoquiLook = 'coqui' | 'coquiLooksUp' | 'coquiLooksSide' | 'coquiSings' | 'coquiEats' | 'coquiYum';

/** Its snack: its tongue is out, or it has just swallowed; null when it isn't having one. */
export type CoquiSnack = 'eating' | 'yum' | null;

/**
 * The coquí eats while its tongue is out, whatever else; it sings while it's
 * singing; it looks pleased just after a snack; otherwise it looks the way it's
 * hopping, while it hops across; otherwise it looks up while there are
 * clouds, and sits and smiles when the sun is out.
 */
export function coquiLook(
  singing: boolean,
  clouds: number,
  hoppingAcross = false,
  snack: CoquiSnack = null,
): CoquiLook {
  if (snack === 'eating') return 'coquiEats';
  if (singing) return 'coquiSings';
  if (snack === 'yum') return 'coquiYum';
  if (hoppingAcross) return 'coquiLooksSide';
  return clouds > 0 ? 'coquiLooksUp' : 'coqui';
}

/**
 * Where the coquí lands when it hops from `from` toward a caught letter at
 * `toward`, both as fractions of the width: all the way if it's near, or
 * `most` of the width at a time, and never off the screen.
 */
export function coquiHop(from: number, toward: number, most: number): number {
  const step = Math.min(Math.max(toward - from, -most), most);
  return Math.min(Math.max(from + step, 0), 1);
}

/**
 * Where the coquí's feet are, down the screen: up in the bromeliad, by as
 * much of it as has grown (`grown`, 0 before it's there, to 1), or on the
 * ground before it grows.
 */
export function coquiPerch(ground: number, bromeliaHeight: number, grown: number): number {
  return ground - bromeliaHeight * GARDEN.coqui.perchOfBromelia * Math.min(Math.max(grown, 0), 1);
}
