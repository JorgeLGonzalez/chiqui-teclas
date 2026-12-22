/**
 * The shows a level-up can bring (SPEC: Rewards, Level-up celebration): which
 * one comes next, and how each moves, as functions of how far through the
 * show is (`t`, 0 to 1). Pure: no Phaser, React or DOM. Only the choice is
 * random, from the rewards' own seeded stream. The flowers move themselves
 * (`src/game/flowerShower.ts`).
 */
import { CELEBRATION } from '../config';
import type { Random } from './random';
import type { Point } from './starBurst';

export const LEVEL_UP_SHOWS = ['flowers', 'fireworks', 'choir', 'kites', 'parranda'] as const;
export type LevelUpShow = (typeof LEVEL_UP_SHOWS)[number];

/** The next level-up's show: any one but `last`, each equally likely. */
export function nextLevelUpShow(random: Random, last: LevelUpShow | null): LevelUpShow {
  return random.pick(LEVEL_UP_SHOWS.filter((show) => show !== last));
}

const { fireworks, choir, kites, parranda } = CELEBRATION.shows;

function clamp01(t: number): number {
  return Math.min(Math.max(t, 0), 1);
}

function smoothStep(t: number): number {
  const at = clamp01(t);
  return at * at * (3 - 2 * at);
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

/** How dark the dusk behind the fireworks is (an alpha): it comes and goes once, softly, with no flashing. */
export function duskAt(t: number): number {
  return fireworks.duskAlpha * smoothStep(Math.min(clamp01(t) / 0.15, (1 - clamp01(t)) / 0.2));
}

/** A firework: where it is (fractions of the width and of the sky's height), and how far its burst is, or null while it's a spark going up. */
export interface Firework extends Point {
  readonly burst: number | null;
}

/** Firework `index` at `t`, or null before it goes up and once it has faded. */
export function fireworkAt(t: number, index: number): Firework | null {
  // One after another, the last one done just before the end.
  const life = fireworks.lifeOfShow;
  const start = (index / (fireworks.count - 1)) * (0.97 - life);
  const at = (t - start) / life;
  if (at < 0 || at >= 1) return null;
  const x = 0.1 + 0.8 * fraction(0.3 + index * 0.618034);
  const top = 0.14 + 0.34 * fraction(index * 0.618034 * 2);
  if (at < fireworks.riseOfLife) {
    const up = at / fireworks.riseOfLife;
    return { x, y: 1 - (1 - top) * (1 - (1 - up) ** 2), burst: null };
  }
  return { x, y: top, burst: (at - fireworks.riseOfLife) / (1 - fireworks.riseOfLife) };
}

/** Little coquí `index` of the choir: where it sits (a fraction of the width), how far it has popped up (a scale), and whether it's singing now. */
export function choirAt(t: number, index: number): { readonly x: number; readonly scale: number; readonly sings: boolean } {
  const x = (index + 0.5) / choir.count;
  const at = clamp01(t);
  const up = clamp01((at - 0.03 * index) / 0.12);
  const down = smoothStep((at - 0.88) / 0.12);
  // A little past its full size as it pops up, then back.
  const popped = smoothStep(up) + Math.sin(up * Math.PI) * 0.2;
  // They sing in turn, along the row and round again.
  const turn = fraction(at * choir.rounds - (index % choir.parts) / choir.parts);
  const sings = up >= 1 && turn < 0.6;
  const puff = sings ? Math.sin((turn / 0.6) * Math.PI) * choir.puff : 0;
  return { x, scale: popped * (1 - down) * (1 + puff), sings };
}

/** Kite `index`: where it is (x a fraction of the width; y 1 at the ground and 0 at the top, going past both), and its tilt in degrees. */
export function kiteAt(t: number, index: number): Point & { readonly tilt: number } {
  const start = index * kites.stagger;
  const at = clamp01((clamp01(t) - start) / (1 - kites.stagger * (kites.count - 1)));
  const from = 0.04 + 0.72 * fraction(0.1 + index * 0.618034);
  const sway = Math.sin(at * Math.PI * 2 * kites.sways + index * 1.7);
  return {
    x: from + kites.driftOfWidth * at + sway * kites.swayOfWidth,
    y: 1.25 - 1.6 * at,
    tilt: 14 + sway * kites.tiltDegrees,
  };
}

/** Marcher `index` of the parranda, the first in front: where it is in pixels, with `spacing` pixels between them, how far up its hop it is (0 to 1), and its tilt in degrees. */
export function marcherAt(
  t: number,
  index: number,
  width: number,
  spacing: number,
): { readonly x: number; readonly lift: number; readonly tilt: number } {
  const at = clamp01(t);
  const step = Math.sin((at * parranda.steps + (index % 2) / 2) * Math.PI);
  return {
    x: at * (width + spacing * (parranda.count + 1)) - spacing * (index + 1),
    lift: Math.abs(step),
    tilt: step * parranda.tiltDegrees,
  };
}
