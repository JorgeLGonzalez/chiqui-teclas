/**
 * Where the raindrops are (SPEC: Rewards, Weather). Pure: the sky draws a
 * line for each drop this returns. No randomness, so nothing touches the
 * game's seed.
 *
 * Each drop is drawn leaning down to the left and falls the way it leans, so
 * it slides along its own line. Drops start spread across the width and a
 * fall's worth to the right of it, so the screen stays evenly covered as they
 * drift left; a drop that leaves at the bottom comes back in at the top.
 */
import { WEATHER } from '../config';

export interface RainArea {
  /** The play area's width and height, in pixels. */
  readonly width: number;
  readonly height: number;
  /** A drop's length, in pixels. */
  readonly length: number;
}

/** A drop as a line, from its top end to its bottom end, in pixels. */
export interface Drop {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * The drops after `fallen` falls' worth of time (one is the time a drop takes
 * to cross the play area; 0 holds them still). `WEATHER.rain.drops` of them
 * are on screen at a time.
 */
export function rainDrops({ width, height, length }: RainArea, fallen: number): Drop[] {
  const { slant, drops } = WEATHER.rain;
  const lean = length * slant;
  /** How far a drop goes across in one fall, top of the screen to past the bottom. */
  const fall = height + length;
  const drift = fall * slant;
  // Spread over the width plus a fall's drift, with more drops so as many are on screen.
  const across = width + lean + drift;
  const count = Math.round((drops * across) / (width + lean));
  const result: Drop[] = [];
  for (let i = 0; i < count; i += 1) {
    // Across, spread evenly by the golden ratio; down, scattered by a fixed
    // hash of the drop's number, so the drops don't line up in stripes.
    const start = fraction(i * 0.618034 + 0.11) * across;
    const progress = fraction(fraction(Math.sin(i * 12.9898) * 43758.5453) + fallen);
    const x1 = start - progress * drift;
    const y1 = progress * fall - length;
    result.push({ x1, y1, x2: x1 - lean, y2: y1 + length });
  }
  return result;
}

function fraction(value: number): number {
  return value - Math.floor(value);
}
