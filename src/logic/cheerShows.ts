/**
 * The shows that build toward the level-up (SPEC: Rewards, Cheer every 10
 * hits): which one each cheer brings, and how a rainbow, the parrots and the
 * dancing plants move, as functions of how far through the show is (`t`, 0
 * to 1). Pure: no Phaser, React or DOM, and no randomness.
 */
import { REWARDS } from '../config';
import type { Point } from './starBurst';

/** What a cheer brings besides the sun's spin. */
export type CheerShow = 'rainbow' | 'parrots' | 'dance';

const SHOWS: readonly (CheerShow | null)[] = [null, 'rainbow', 'parrots', 'dance'];

/** The show for the cheer that brought the hits toward the next level to `towardLevel`: none at 10 (only the sun) or at the level-up (0), which has its own celebration. */
export function cheerShow(towardLevel: number): CheerShow | null {
  return SHOWS[towardLevel / REWARDS.hitsPerCheer - 1] ?? null;
}

const { rainbow, parrots, dance } = REWARDS.shows;

function clamp01(t: number): number {
  return Math.min(Math.max(t, 0), 1);
}

function smoothStep(t: number): number {
  const at = clamp01(t);
  return at * at * (3 - 2 * at);
}

/** How much of the rainbow is drawn, from its left foot (0 to 1), and how much of its color shows. `still` (reduced motion) fades it in whole. */
export function rainbowAt(t: number, still = false): { readonly drawn: number; readonly alpha: number } {
  const arriving = smoothStep(t / rainbow.drawnBy);
  const leaving = 1 - smoothStep((t - rainbow.fadeFrom) / (1 - rainbow.fadeFrom));
  return { drawn: still ? 1 : arriving, alpha: rainbow.alpha * leaving * (still ? arriving : 1) };
}

/** The rainbow's middle, on the ground, and its outer radius, in a play area this size. */
export function rainbowPlace(width: number, ground: number): Point & { readonly radius: number } {
  return {
    x: width * rainbow.across,
    y: ground,
    radius: Math.min(width * rainbow.mostOfWidth, ground * rainbow.mostOfHeight),
  };
}

/** Where parrot `index` is, flying left to right in a loose V behind the first; off the screen at both ends of the show. */
export function parrotAt(
  t: number,
  index: number,
  width: number,
  playHeight: number,
  size: number,
): Point & { readonly wingsUp: boolean } {
  // Behind the leader, one above and one below in turn.
  const rank = Math.ceil(index / 2);
  const side = index % 2 === 0 ? 1 : -1;
  const back = rank * size * parrots.backOfSize;
  const longest = Math.ceil((parrots.count - 1) / 2) * size * parrots.backOfSize;
  const at = clamp01(t);
  const beats = (at * parrots.ms) / parrots.flapMs + index * 0.3;
  return {
    x: -size + at * (width + size * 2 + longest) - back,
    y:
      playHeight * (parrots.fromTop - parrots.climb * at) +
      side * rank * size * parrots.apartOfSize +
      Math.sin(beats * Math.PI * 2) * size * parrots.bobOfSize,
    wingsUp: beats % 1 < 0.5,
  };
}

/** How plant `index` leans (degrees) and stretches (a scale) as it dances; neighbors lean opposite ways, and all stand still at both ends. */
export function danceAt(t: number, index: number): { readonly lean: number; readonly stretch: number } {
  const at = clamp01(t);
  const big = smoothStep(Math.min(at / 0.12, (1 - at) / 0.2));
  const beat = at * dance.sways * Math.PI * 2;
  return {
    lean: Math.sin(beat) * big * dance.leanDegrees * (index % 2 === 0 ? 1 : -1),
    stretch: 1 + Math.sin(beat * 2) * big * dance.stretch,
  };
}
