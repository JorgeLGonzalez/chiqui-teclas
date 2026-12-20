/**
 * Noticing that nobody is playing (SPEC: Mechanics, Nobody playing). Pure:
 * each function returns a new state. The play scene's `Round` keeps one, on
 * its own clock (the game seconds it has been stepped), so the clock waits
 * while the game is paused, and a replay with the same keys at the same steps
 * pauses at the same moment.
 *
 * - Nobody is playing when no key or tap has come for `IDLE.seconds`, or
 *   `IDLE.missesInARow` letters in a row reached the bottom with no key or
 *   tap between them, whichever comes first.
 * - Misses alone don't count as playing: they happen without her.
 * - A key or a tap (right, wrong or during a calm down), the start of a game
 *   and a resume all count as someone being there, and start it over.
 */
import { IDLE } from '../config';

export interface Idle {
  /** When someone was last seen (a key, a tap, a start or a resume), on the round's clock. */
  readonly seenAt: number;
  /** Letters that reached the bottom since then. */
  readonly missesInARow: number;
}

/**
 * Slack for comparing times summed from fixed steps, which drift by a hair:
 * 1200 steps of 1/60 s may add up to a little under 20 s.
 */
const EPSILON = 1e-9;

/** Someone is here at `now`: a key, a tap, the game's start or a resume. */
export function seen(now: number): Idle {
  return { seenAt: now, missesInARow: 0 };
}

/** A letter reached the bottom. */
export function letterMissed(idle: Idle): Idle {
  return { ...idle, missesInARow: idle.missesInARow + 1 };
}

/** Whether nobody is playing at `now`: too long without a key or tap, or too many misses in a row. */
export function nobodyPlaying(idle: Idle, now: number): boolean {
  return idle.missesInARow >= IDLE.missesInARow || now - idle.seenAt >= IDLE.seconds - EPSILON;
}
