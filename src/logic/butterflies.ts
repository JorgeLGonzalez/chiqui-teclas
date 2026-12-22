/**
 * The butterflies that caught letters turn into (SPEC: Rewards, Fancy hits;
 * Garden): which plant each one settles on, and how it flies there. Pure:
 * each function returns a new flock, and the scene draws it. No randomness.
 */
import { GARDEN } from '../config';
import { plantsAt, type PlantName } from './garden';
import type { Point } from './starBurst';

/** A place to settle: one of `GARDEN.butterflies.spots`, on a plant. */
export interface ButterflyPerch {
  readonly plant: PlantName;
  readonly spot: number;
}

export interface Butterfly extends ButterflyPerch {
  readonly id: number;
}

/** The butterflies in the garden, oldest first; never two on one perch. */
export type Flock = readonly Butterfly[];

export interface FlockChange {
  readonly flock: Flock;
  /** The ids of those that fly away, having lost their place. */
  readonly leaving: readonly number[];
}

/** The free perch nearest to `x` (a fraction of the width) at this level; the first spot of a plant before its others. */
function nearestFree(flock: Flock, x: number, level: number): ButterflyPerch | null {
  const free = plantsAt(level).flatMap((plant) =>
    GARDEN.butterflies.spots
      .map((_, spot) => ({ plant: plant.name, spot, away: Math.abs(plant.x - x) }))
      .filter((perch) => !flock.some((other) => other.plant === perch.plant && other.spot === perch.spot)),
  );
  const [nearest] = free.sort((a, b) => a.away - b.away || a.spot - b.spot);
  return nearest === undefined ? null : { plant: nearest.plant, spot: nearest.spot };
}

/**
 * A letter caught at `x` turned into butterfly `id`: it settles at the
 * nearest free perch. When the garden is full, or has
 * `GARDEN.butterflies.most`, the oldest flies away to make room.
 */
export function addButterfly(flock: Flock, id: number, x: number, level: number): FlockChange {
  const perches = plantsAt(level).length * GARDEN.butterflies.spots.length;
  const keep = Math.min(GARDEN.butterflies.most, perches) - 1;
  const leaving = flock.slice(0, Math.max(flock.length - keep, 0));
  const staying = flock.slice(leaving.length);
  const perch = nearestFree(staying, x, level);
  return {
    flock: perch === null ? staying : [...staying, { id, ...perch }],
    leaving: leaving.map((butterfly) => butterfly.id),
  };
}

/** The level changed: those on a plant that's gone move to the nearest free perch, or fly away if there's none. */
export function resettle(flock: Flock, level: number): FlockChange {
  const here = new Set(plantsAt(level).map((plant) => plant.name));
  let next: Flock = flock.filter((butterfly) => here.has(butterfly.plant));
  const leaving: number[] = [];
  for (const { id, plant } of flock.filter((butterfly) => !here.has(butterfly.plant))) {
    const x = GARDEN.plants.find((other) => other.name === plant)?.x ?? 0.5;
    const perch = nearestFree(next, x, level);
    if (perch === null) leaving.push(id);
    else next = [...next, { id, ...perch }];
  }
  return { flock: next, leaving };
}

/**
 * Where a butterfly is on its way from `from` to `to`, `t` from 0 to 1:
 * easing along, fluttering side to side and up and down by up to `sway`,
 * and exactly at each end.
 */
export function flutter(t: number, from: Point, to: Point, sway: number): Point {
  const at = Math.min(Math.max(t, 0), 1);
  const along = at * at * (3 - 2 * at);
  const wander = Math.sin(at * Math.PI) * sway;
  const wave = at * Math.PI * 2 * GARDEN.butterflies.swings;
  return {
    x: from.x + (to.x - from.x) * along + Math.sin(wave) * wander,
    y: from.y + (to.y - from.y) * along + Math.sin(wave * 2) * wander * 0.4,
  };
}

/** How open its wings are at `timeMs`, from `GARDEN.butterflies.closed` to 1: fast while it flies, slow at rest. */
export function wings(timeMs: number, flying: boolean): number {
  const { closed, flapMs, restFlapMs } = GARDEN.butterflies;
  const beat = (1 + Math.cos((timeMs / (flying ? flapMs : restFlapMs)) * Math.PI * 2)) / 2;
  return closed + (1 - closed) * beat;
}
