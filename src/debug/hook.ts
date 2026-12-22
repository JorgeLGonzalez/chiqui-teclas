/**
 * `window.__chiqui`, turned on by `?debug=1` in any build (SPEC: Built for AI
 * agents, Debug hook). Agents read and drive the game here instead of from
 * canvas pixels:
 *
 * - `state()`: the Redux state (settings, session, records, levels, caught, stickers).
 * - `letters()`: the letters on screen; `x` and `y` are fractions of the
 *   play area (y runs from 0 at the top to 1, a miss), `speed` is play-area
 *   heights per second, and `color` is the letter's fill color.
 * - `events(n)`: the last n bus events (20 if n is left out), oldest first.
 * - `pause()` / `resume()`: hold and release the scene's real-time clock.
 *   While held, only `step()` moves the game; keys still work. This is not
 *   the player's pause screen (that's Esc or a hidden tab).
 * - `step(ms)`: moves the game ahead by exactly `ms` of game time, at once,
 *   without waiting for frames, and returns the bus events it caused. It
 *   ignores `?speed=`, which only scales real time. When nobody is playing
 *   (no key or tap for 20 s of game time, or 3 letters in a row falling
 *   untouched), the game pauses itself with "¿Sigues ahí?": the step stops
 *   at the `idlePause` event, and later steps throw until Space resumes.
 * - `spawn(char, x?)`: puts a letter on screen now, centered at `x` (a
 *   fraction of the width) or at a random free spot.
 * - `weather()`: the cloud count and whether it's raining; sunny before a
 *   game starts.
 * - `garden()`: the garden's plants, in the order she grew them (one per
 *   level); none before a game starts.
 * - `butterflies()`: the plants with a butterfly on them, or on its way,
 *   oldest first (one plant can have a few).
 * - `levelUpShow()`: the show a level-up brought, while it's on: `flowers`,
 *   `fireworks`, `choir`, `kites` or `parranda`; else null.
 * - `cheerShow()`: the show a cheer brought, while it's on: `rainbow` (at 20
 *   hits toward the next level), `parrots` (30) or `dance` (40); else null.
 * - `sun()`: what the sun's rays are doing: `stretch` (at a hit), `spin` (at
 *   a cheer) or `celebrate` (at a level-up); null when they only shine.
 * - `coqui()`: how the garden's coquí looks: `coqui` (sitting), `coquiSings`
 *   (for a second after a cheer), `coquiLooksSide` (as it hops across, and a
 *   moment after), `coquiEats` and then `coquiYum` (as it snacks on a caught
 *   letter) or `coquiLooksUp` (while there are clouds); null before a game
 *   starts.
 * - `coquiAt()`: where the coquí sits across the screen, as a fraction of the
 *   width (it hops toward each caught letter); null before a game starts.
 * - `tap(char)`: in tap mode, taps that letter's key on the keyboard hint as
 *   a finger would (a touch `pointerdown`, then `pointerup`), and returns the
 *   bus events it caused. It throws when no tap keyboard is on screen.
 * - `longFrames()`: the recent frames that took longer than
 *   `DEBUG.longFrameMs` (the page's main thread was blocked, and the game
 *   froze), each with the bus events since the frame before. Each is also
 *   written to the console as `[chiqui] {"longFrame":{"ms":…,"events":[…]}}`.
 *   Only a long frame after a normal one counts, so a page drawing about one
 *   frame a second (a hidden preview pane) logs a few, not one a second. Frames
 *   aren't timed while the clock is held or the page is hidden.
 *
 * To start a game or type, send key events to the window, as a keyboard
 * would: Space starts, letters are typed, Esc pauses. A key event turns
 * Automatic tap mode off, as a physical keyboard does.
 */
import { DEBUG } from '../config';
import type { EventBus } from '../game/bus';
import { toLetter, type Letter } from '../logic/letters';
import type { FallingLetter } from '../logic/round';
import { SUNNY, type WeatherView } from '../logic/weather';
import type { RootState } from '../state/store';
import { createEventLog, type DebugEvent } from './eventLog';
import { createLongFrameLog, type FrameSource, type LongFrame } from './longFrames';
import type { SceneLink } from './sceneLink';

export type { DebugEvent } from './eventLog';
export type { LongFrame } from './longFrames';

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
  garden(): string[];
  butterflies(): string[];
  levelUpShow(): string | null;
  cheerShow(): string | null;
  sun(): string | null;
  coqui(): string | null;
  coquiAt(): number | null;
  tap(char: string): DebugEvent[];
  longFrames(): LongFrame[];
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
  /**
   * Taps a key of the tap keyboard as a finger would. False when there's no
   * tap keyboard on screen. In the app it sends pointer events to the page.
   */
  readonly tapKey: (letter: Letter) => boolean;
  /** Animation frames, for the long-frame log; without them, `longFrames()` is always empty. */
  readonly frames?: FrameSource;
}

export function createDebugHook({ bus, store, link, write, tapKey, frames }: DebugHookOptions): ChiquiDebug {
  const log = createEventLog(bus, { kept: DEBUG.eventsKept, write });
  const longFrames =
    frames === undefined
      ? null
      : createLongFrameLog({
          log,
          frames,
          clockHeld: () => link.clockHeld,
          thresholdMs: DEBUG.longFrameMs,
          kept: DEBUG.longFramesKept,
          write,
        });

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
    garden() {
      return [...(link.current()?.garden() ?? [])];
    },
    butterflies() {
      return [...(link.current()?.butterflies() ?? [])];
    },
    levelUpShow() {
      return link.current()?.levelUpShow() ?? null;
    },
    cheerShow() {
      return link.current()?.cheerShow() ?? null;
    },
    sun() {
      return link.current()?.sun() ?? null;
    },
    coqui() {
      return link.current()?.coqui() ?? null;
    },
    coquiAt() {
      return link.current()?.coquiAt() ?? null;
    },
    tap(char) {
      const letter = toLetter(char);
      if (letter === null) {
        throw new RangeError(`tap() needs one letter, A to Z or Ñ; got ${JSON.stringify(char)}`);
      }
      const before = log.lastSeq;
      if (!tapKey(letter)) {
        throw new Error(`No tap keyboard with a ${letter} key on screen: tap mode is off, or no game is playing`);
      }
      return log.since(before);
    },
    longFrames: () => longFrames?.latest() ?? [],
  };
}
