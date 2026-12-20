/**
 * `window.__chiqui`, turned on by `?debug=1` in any build (SPEC: Built for AI
 * agents, Debug hook). Agents read and drive the game here instead of from
 * canvas pixels:
 *
 * - `state()`: the Redux state (settings, session, records).
 * - `letters()`: the letters on screen; `x` and `y` are fractions of the
 *   play area (y runs from 0 at the top to 1, a miss), `speed` is play-area
 *   heights per second, and `color` is the letter's fill color.
 * - `events(n)`: the last n bus events (20 if n is left out), oldest first.
 * - `pause()` / `resume()`: hold and release the scene's real-time clock.
 *   While held, only `step()` moves the game; keys still work. This is not
 *   the player's pause screen (that's Esc or a hidden tab).
 * - `step(ms)`: moves the game ahead by exactly `ms` of game time, at once,
 *   without waiting for frames, and returns the bus events it caused. It
 *   ignores `?speed=`, which only scales real time.
 * - `spawn(char, x?)`: puts a letter on screen now, centered at `x` (a
 *   fraction of the width) or at a random free spot.
 * - `weather()`: the cloud count and whether it's raining; sunny before a
 *   game starts.
 *
 * To start a game or type, send key events to the window, as a keyboard
 * would: Space starts, letters are typed, Esc pauses.
 */
import { DEBUG } from '../config';
import type { EventBus } from '../game/bus';
import { toLetter } from '../logic/letters';
import type { FallingLetter } from '../logic/round';
import { SUNNY, type WeatherView } from '../logic/weather';
import type { RootState } from '../state/store';
import { createEventLog, type DebugEvent } from './eventLog';
import type { SceneLink } from './sceneLink';

export type { DebugEvent } from './eventLog';

/** A letter on screen, as `letters()` gives it. */
export type DebugLetter = FallingLetter;

export interface ChiquiDebug {
  state(): RootState;
  letters(): DebugLetter[];
  events(count?: number): DebugEvent[];
  pause(): void;
  resume(): void;
  step(ms: number): DebugEvent[];
  spawn(char: string, x?: number): DebugLetter;
  weather(): WeatherView;
}

declare global {
  interface Window {
    /** Present only with `?debug=1`. */
    __chiqui?: ChiquiDebug;
  }
}

export interface DebugHookOptions {
  readonly bus: EventBus;
  readonly store: { getState(): RootState };
  readonly link: SceneLink;
  /** Writes one event-log line; `console.log` in the app. */
  readonly write: (line: string) => void;
}

export function createDebugHook({ bus, store, link, write }: DebugHookOptions): ChiquiDebug {
  const log = createEventLog(bus, { kept: DEBUG.eventsKept, write });

  const scene = () => {
    const current = link.current();
    if (current === null) {
      throw new Error('The play scene has not started yet');
    }
    return current;
  };

  return {
    state: () => store.getState(),
    letters: () => (link.current()?.letters() ?? []).map((letter) => ({ ...letter })),
    events: (count = DEBUG.defaultEventCount) => log.latest(count),
    pause: () => link.holdClock(true),
    resume: () => link.holdClock(false),
    step(ms) {
      if (!(Number.isFinite(ms) && ms >= 0)) {
        throw new RangeError(`step() needs a number of milliseconds, 0 or more; got ${ms}`);
      }
      const before = log.lastSeq;
      scene().advance(ms / 1000);
      return log.since(before);
    },
    spawn(char, x) {
      const letter = toLetter(char);
      if (letter === null) {
        throw new RangeError(`spawn() needs one letter, A to Z or Ñ; got ${JSON.stringify(char)}`);
      }
      return { ...scene().spawn(letter, x) };
    },
    weather() {
      const { clouds, raining } = link.current()?.weather() ?? SUNNY;
      return { clouds, raining };
    },
  };
}
