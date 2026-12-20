/**
 * Key mashing and the calm down it brings (SPEC: Mechanics, Key mashing).
 * Pure: each function returns a new state. The play scene's `Round` keeps
 * one, on its own clock (the game seconds it has been stepped), so a replay
 * with the same keys at the same steps notices the same mashing.
 *
 * - `MASHING.wrongKeys` wrong keys within `MASHING.wrongKeysSeconds`, or
 *   `MASHING.fastKeys` keys of any kind within `MASHING.fastKeysSeconds`, is
 *   mashing. Taps in tap mode are keys like any other.
 * - The key that makes it mashing starts a calm down of
 *   `MASHING.calmDownSeconds`. Keys before it stay as they were: a hit just
 *   before the mashing was noticed still counts.
 * - During a calm down keys do nothing, and don't make it longer.
 * - Counting starts again from nothing when a calm down ends.
 */
import { MASHING } from '../config';

export interface Mashing {
  /** When each recent key came, on the round's clock, oldest first. Only the last few are kept. */
  readonly keys: readonly number[];
  /** When each recent wrong key came, the same way. */
  readonly wrongKeys: readonly number[];
  /** When the calm down ends, on the round's clock, or null when there is none. */
  readonly calmUntil: number | null;
}

/** No keys yet and no calm down: a game's start, and just after a calm down. */
export const NOT_MASHING: Mashing = { keys: [], wrongKeys: [], calmUntil: null };

/**
 * Slack for comparing times summed from fixed steps, which drift by a hair:
 * 120 steps of 1/60 s may add up to a little under 2 s, and 6 steps to a
 * little under 0.1 s.
 */
const EPSILON = 1e-9;

/** Whether a calm down is on. */
export function calming(mashing: Mashing): boolean {
  return mashing.calmUntil !== null;
}

/**
 * A key (or a tap) at `now`, wrong or not. During a calm down it changes
 * nothing and `calmDown` is false. Otherwise `calmDown` says whether it makes
 * it mashing, and if so the calm down has started and this key, like every
 * key until it ends, should do nothing.
 */
export function keyPressed(
  mashing: Mashing,
  now: number,
  wrong: boolean,
): { readonly mashing: Mashing; readonly calmDown: boolean } {
  if (calming(mashing)) {
    return { mashing, calmDown: false };
  }
  const keys = recent([...mashing.keys, now], now, MASHING.fastKeys, MASHING.fastKeysSeconds);
  const wrongKeys = wrong
    ? recent([...mashing.wrongKeys, now], now, MASHING.wrongKeys, MASHING.wrongKeysSeconds)
    : recent(mashing.wrongKeys, now, MASHING.wrongKeys, MASHING.wrongKeysSeconds);
  if (keys.length >= MASHING.fastKeys || wrongKeys.length >= MASHING.wrongKeys) {
    return { mashing: { ...NOT_MASHING, calmUntil: now + MASHING.calmDownSeconds }, calmDown: true };
  }
  return { mashing: { keys, wrongKeys, calmUntil: null }, calmDown: false };
}

/**
 * The round's clock reached `now`. `calmOver` is true when that ends the
 * calm down, and the count starts again from nothing.
 */
export function timePassed(mashing: Mashing, now: number): { readonly mashing: Mashing; readonly calmOver: boolean } {
  if (mashing.calmUntil !== null && now >= mashing.calmUntil - EPSILON) {
    return { mashing: NOT_MASHING, calmOver: true };
  }
  return { mashing, calmOver: false };
}

/**
 * The times less than `seconds` before `now`, at most the last `count` of
 * them. Exactly `seconds` apart is not within: on the 60 Hz clock, keys 6
 * steps apart are 0.1 seconds apart, give or take a hair, and don't count.
 */
function recent(times: readonly number[], now: number, count: number, seconds: number): number[] {
  return times.filter((time) => now - time < seconds - EPSILON).slice(-count);
}
