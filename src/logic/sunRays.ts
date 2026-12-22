/**
 * How the sun's rays look at a moment (SPEC: Rewards, Sun): short, chunky
 * rays that pulse, stretch at a hit, spin at a cheer, and grow, spin and
 * turn rainbow colors at a level-up. Pure functions of time, so the scene
 * only draws what it gets on each frame. No Phaser, React or DOM, and no
 * randomness. Lengths are in sun radii from the sun's center.
 */
import { WEATHER } from '../config';
import { mixColors } from './color';

/** What the rays are doing; each move's number is how far through it is, from 0 to 1, or null when it isn't on. */
export interface SunMoves {
  readonly stretch: number | null;
  readonly spin: number | null;
  readonly celebrate: number | null;
}

/** A sun doing nothing but shine. */
export const RESTING: SunMoves = { stretch: null, spin: null, celebrate: null };

export interface SunRay {
  /** Clockwise from straight right, in radians. */
  readonly angle: number;
  readonly inner: number;
  readonly outer: number;
  readonly color: string;
}

/** A speck of light on its way out from the sun. */
export interface SunSpeck {
  readonly angle: number;
  readonly distance: number;
  readonly alpha: number;
}

const TURN = Math.PI * 2;

/**
 * The rays at `timeMs`, with the sky dimmed `dim` of the way (0 sunny, 1 its
 * darkest), which shortens them. `still` is reduced motion: they don't pulse,
 * stretch, spin or grow, and a level-up only changes their colors.
 */
export function sunRays(timeMs: number, dim: number, moves: SunMoves, still = false): SunRay[] {
  const { rays } = WEATHER.sun;
  const party = moves.celebrate === null ? 0 : swell(moves.celebrate);
  const stretch = moves.stretch === null ? 0 : Math.sin(moves.stretch * Math.PI);
  const turned = still
    ? 0
    : easeInOut(moves.spin ?? 0) * rays.spinTurns + easeInOut(moves.celebrate ?? 0) * rays.celebrateTurns;
  return Array.from({ length: rays.count }, (_, i) => {
    const long = i % 2 === 0;
    // The long rays reach out as the short ones draw in.
    const pulse = Math.sin((timeMs / rays.pulseMs) * TURN) * (long ? 1 : -1) * rays.pulse;
    const moving = still ? 1 : 1 + pulse + stretch * rays.stretch + party * rays.celebrateGrow;
    const length = (long ? rays.longLength : rays.shortLength) * moving * (1 - rays.shortenUnderClouds * clamp(dim));
    const rainbow = rays.rainbow[i % rays.rainbow.length] ?? rays.color;
    return {
      angle: (i / rays.count + turned) * TURN,
      inner: rays.from,
      outer: rays.from + length,
      color: mixColors(rays.color, rainbow, party),
    };
  });
}

/** The specks of light drifting out from the sun, fading in and out; fewer to see as the sky dims, none with reduced motion. */
export function sunSpecks(timeMs: number, dim: number, still = false): SunSpeck[] {
  const { specks } = WEATHER.sun;
  if (still) return [];
  return Array.from({ length: specks.count }, (_, i) => {
    const t = fraction(timeMs / specks.driftMs + i / specks.count);
    return {
      // Spread round the sun by the golden ratio, so they don't line up.
      angle: fraction(i * 0.618034) * TURN,
      distance: specks.from + (specks.to - specks.from) * t,
      alpha: Math.sin(t * Math.PI) * specks.alpha * (1 - clamp(dim)),
    };
  });
}

/** Up to 1 at the start, down to 0 at the end, and 1 in between. */
function swell(t: number): number {
  return easeInOut(clamp(Math.min(t / 0.2, (1 - t) / 0.25)));
}

function easeInOut(t: number): number {
  return (1 - Math.cos(clamp(t) * Math.PI)) / 2;
}

function clamp(t: number): number {
  return Math.min(Math.max(t, 0), 1);
}

function fraction(value: number): number {
  return value - Math.floor(value);
}
