/**
 * The typed event bus between the play scene and React (SPEC: Bridge between
 * Phaser and React). The scene emits what happened in the game; React sends
 * start, pause and resume. Only discrete events go through it, a few per
 * second at most.
 *
 * No Phaser import, so the bus and the adapter can be unit-tested in Node.
 */
import type { Mode } from '../config';
import type { Letter } from '../logic/letters';
import type { LetterCase } from '../state/settingsSlice';

/** What the scene needs to start a game. It reads this once and never reads the store. */
export interface GameSetup {
  readonly mode: Mode;
  /** The active letter set; never empty. */
  readonly letters: readonly Letter[];
  readonly letterCase: LetterCase;
  /** Seeds the game's random generator. */
  readonly seed: number;
}

/** Events the scene emits. */
export interface SceneEvents {
  /** A letter was caught. `score` is the score after the hit. */
  hit: { readonly letter: Letter; readonly score: number };
  /** A letter reached the bottom. Lives (null without lives) and level after the miss. */
  miss: { readonly letter: Letter; readonly lives: number | null; readonly level: number };
  /** A letter key that matched nothing on screen. No penalty. */
  wrongKey: { readonly key: Letter };
  levelUp: { readonly level: number };
  gameOver: { readonly mode: Mode; readonly score: number };
  /** The lowest letter on screen, for the keyboard hint; null when there is none. */
  targetChanged: { readonly letter: Letter | null };
}

/** Events React sends to the scene. */
export interface ControlEvents {
  start: GameSetup;
  pause: undefined;
  resume: undefined;
}

export type BusEvents = SceneEvents & ControlEvents;
export type BusEventName = keyof BusEvents;

/** The arguments `emit` takes after the name: none for an event without a payload. */
type PayloadArgs<K extends BusEventName> = BusEvents[K] extends undefined ? [] : [payload: BusEvents[K]];

type Handler<K extends BusEventName> = (payload: BusEvents[K]) => void;

export interface EventBus {
  /** Listens for an event. Returns a function that stops listening. */
  on<K extends BusEventName>(name: K, handler: Handler<K>): () => void;
  emit<K extends BusEventName>(name: K, ...args: PayloadArgs<K>): void;
}

export function createEventBus(): EventBus {
  const handlers = new Map<BusEventName, Set<(payload: unknown) => void>>();
  return {
    on(name, handler) {
      const set = handlers.get(name) ?? new Set();
      handlers.set(name, set);
      const listener = handler as (payload: unknown) => void;
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    emit(name, ...args) {
      // Copy first, so a handler that stops listening doesn't skip another.
      for (const handler of [...(handlers.get(name) ?? [])]) {
        handler(args[0]);
      }
    },
  };
}

/** The app's one bus, shared by the play scene and React. Tests make their own. */
export const gameBus: EventBus = createEventBus();
