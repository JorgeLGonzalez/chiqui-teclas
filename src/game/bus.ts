/**
 * The typed event bus between the play scene and React (SPEC: Bridge between
 * Phaser and React). The scene emits what happened in the game; React sends
 * start, pause, resume, quit and the keys tapped in tap mode; the speech module says what the voice says. Only discrete events go through it, a few per
 * second at most.
 *
 * No Phaser import, so the bus and the adapter can be unit-tested in Node.
 */
import type { Mode, SoundCue } from '../config';
import type { KeyboardKind } from '../logic/layout';
import type { Language } from '../logic/letterNames';
import type { Letter } from '../logic/letters';
import type { ScenePlayback } from '../logic/playback';
import type { CheerPhrase, FancyEffect } from '../logic/rewards';
import type { Target } from '../logic/round';
import type { WeatherView } from '../logic/weather';
import type { LetterCase } from '../state/settingsSlice';

/** What the scene needs to start a game. It reads this once and never reads the store. */
export interface GameSetup {
  readonly mode: Mode;
  /** The level the game starts at: one below the best in this mode (`startingLevel()`). */
  readonly startLevel: number;
  /** The active letter set; never empty. */
  readonly letters: readonly Letter[];
  readonly letterCase: LetterCase;
  /**
   * What's at the bottom of the screen: no keyboard, the keyboard hint, or
   * the bigger keyboard of tap mode. The play area ends above the space it takes.
   */
  readonly keyboard: KeyboardKind;
  /** Whether the keyboard hint's help fades with the level; false for Setup's "Always lit". */
  readonly hintFades: boolean;
  /** Whether sound effects play (the Setup's sound setting). */
  readonly sound: boolean;
  /** Seeds the game's random generator (`?seed=`). */
  readonly seed: number;
  /** Game seconds per real second (`?speed=`); 1 is normal time. */
  readonly speed: number;
  /** The playground: no letters fall and keys do nothing; the scene plays what `playback` asks for. */
  readonly playground?: boolean;
}

/** Events the scene emits. */
export interface SceneEvents {
  /** A letter was caught. `score` is the score after the hit. */
  hit: {
    readonly letter: Letter;
    readonly score: number;
    /** Hits toward the next level after this one; 0 on the hit that levels up (SPEC: Rewards, Progress bar). */
    readonly towardLevel: number;
  };
  /** A letter reached the bottom. Lives (null without lives) and level after the miss. */
  miss: { readonly letter: Letter; readonly lives: number | null; readonly level: number };
  /** A letter key that matched nothing on screen. No penalty. */
  wrongKey: { readonly key: Letter };
  /**
   * Up a level, in this mode (SPEC: Mechanics, Leveling up); the levels slice
   * keeps the highest per mode. The celebration starts: the
   * letters hold and keys do nothing until `celebrationOver`; the scene's
   * flowers fall and the coquí sings, React shows "¡Nivel N!", and the voice
   * says it.
   */
  levelUp: { readonly mode: Mode; readonly level: number };
  /** The level-up's celebration is over: the letters fall again, and keys work. Nothing listens but the debug event log. */
  celebrationOver: undefined;
  /**
   * The hit just before it was a cheer, every 10th of the game (SPEC: Rewards,
   * Cheer every 10 hits): the phrase's key and the game's hit count. React's
   * banner shows the phrase and the voice says it.
   */
  cheer: { readonly phrase: CheerPhrase; readonly hits: number };
  /**
   * The hit just before it was fancy (SPEC: Rewards, Fancy hits): the caught
   * letter does `effect` in place of the normal pop. None with reduced
   * motion, which plays no fancy effects. Nothing listens but the debug event log.
   */
  fancyHit: { readonly effect: FancyEffect };
  gameOver: { readonly mode: Mode; readonly score: number };
  /**
   * Key mashing started a calm down (SPEC: Mechanics, Key mashing): keys and
   * taps do nothing until `calmOver`. The adapter counts it in the `session`
   * slice, the keyboard hint dims, and the voice says "¡Despacio!".
   */
  calmDown: undefined;
  /** The calm down is over and keys work again; also just before a game over that comes during one. */
  calmOver: undefined;
  /**
   * Nobody is playing (SPEC: Mechanics, Nobody playing): no key or tap for a
   * while, or several letters in a row reached the bottom untouched. The
   * scene has paused itself; the adapter pauses the `session` slice with
   * the reason `idle`, React shows "¿Sigues ahí?", the voice asks it, and
   * the analytics count it. `resume` goes on as from any pause. `lives` is
   * the lives now: in Reto, the letters that fell while nobody was playing
   * have given theirs back (null without lives).
   */
  idlePause: { readonly lives: number | null };
  /** The lowest letter on screen and its color, for the keyboard hint; nulls when there is none. */
  targetChanged: Target;
  /**
   * The weather changed: the cloud count, and whether it's raining (SPEC:
   * Rewards, Weather). Nothing listens yet but the debug event log.
   */
  weather: WeatherView;
  /**
   * Reto: a run of hits blew a cloud away and gave its life back (SPEC:
   * Rewards, Weather). `lives` is the lives now; the adapter copies them.
   */
  healed: { readonly lives: number };
  /**
   * A sound effect was played, with sound on: one for each hit, miss, wrong
   * key, level-up (and its choir's or parranda's own), cheer (none when it
   * shares its hit's level-up jingle),
   * calm down and game over. Nothing listens but the debug event log, so agents can
   * check sounds without hearing them.
   */
  sound: { readonly cue: SoundCue };
  /**
   * What the `idle` sound gate did to the audio context (SPEC: Debug, Audio
   * switches): woke it and why, how long waking took, put it to sleep. Emitted
   * by `createGame`, only for the debug event log.
   */
  audio: { readonly note: string };
}

/** What the voice says, for the debug event log. Emitted by `src/audio/speech.ts`, not the scene. */
export interface SpeechEvents {
  /**
   * One for each thing the voice is asked to say (a caught letter's name, the
   * Title's "Press Space to play"). `voice` and `voiceLang` are the voice
   * chosen for `language`; both null when the device has none, and then
   * nothing is heard. `voice` null with a `voiceLang` means every voice for
   * the language failed, so it is said with only that language tag. Nothing
   * listens but the debug event log.
   */
  speak: {
    readonly text: string;
    readonly language: Language;
    readonly voice: string | null;
    readonly voiceLang: string | null;
  };
  /**
   * What became of something handed to the browser to say: it started, it
   * ended, or it failed. `error` is the browser's error code (`canceled` when
   * the voice itself cut it short, which isn't a failure), or `noStart` when
   * it never started in time or ended without starting. An `end` has the
   * error `noEnd` when the browser never said it ended and it was cut short.
   */
  utterance: {
    readonly text: string;
    readonly outcome: 'start' | 'end' | 'error';
    readonly error: string | null;
  };
  /** The voice stopped trying for the page's life after `failures` failures in a row (SPEC: Spoken letters). */
  speechGaveUp: { readonly failures: number };
  /**
   * The browser's voice list changed: how many voices it listed, how many
   * are left once repeats are dropped, and its Spanish and English voices as
   * the browser listed them, repeats and all, each as `name|lang|voiceURI`.
   */
  voices: { readonly listed: number; readonly count: number; readonly voices: readonly string[] };
}

/**
 * Events React sends to the scene. The scene listens from the moment it is
 * made, so a `start` sent before it has finished loading still takes effect.
 */
export interface ControlEvents {
  start: GameSetup;
  pause: undefined;
  resume: undefined;
  /** Ends the game without a game over (back to Title) and clears the screen. */
  quit: undefined;
  /**
   * In tap mode, a key of the keyboard hint was tapped (SPEC: Input, Tap
   * mode). The scene handles it exactly as a press of that letter's key.
   */
  keyTapped: { readonly key: Letter };
  /** The playground plays something back (SPEC: Built for AI agents, Playground). Ignored in a real game. */
  playback: ScenePlayback;
}

export type BusEvents = SceneEvents & SpeechEvents & ControlEvents;
export type BusEventName = keyof BusEvents;

/** The arguments `emit` takes after the name: none for an event without a payload. */
type PayloadArgs<K extends BusEventName> = BusEvents[K] extends undefined ? [] : [payload: BusEvents[K]];

type Handler<K extends BusEventName> = (payload: BusEvents[K]) => void;

/** Any one event with its name, for listeners that hear every event (the debug log). */
export type AnyBusEvent = { [K in BusEventName]: { readonly name: K; readonly payload: BusEvents[K] } }[BusEventName];

export interface EventBus {
  /** Listens for an event. Returns a function that stops listening. */
  on<K extends BusEventName>(name: K, handler: Handler<K>): () => void;
  /** Listens for every event, after the listeners for that event. Returns a function that stops listening. */
  onAny(handler: (event: AnyBusEvent) => void): () => void;
  emit<K extends BusEventName>(name: K, ...args: PayloadArgs<K>): void;
}

export function createEventBus(): EventBus {
  const handlers = new Map<BusEventName, Set<(payload: unknown) => void>>();
  const anyHandlers = new Set<(event: AnyBusEvent) => void>();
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
    onAny(handler) {
      anyHandlers.add(handler);
      return () => {
        anyHandlers.delete(handler);
      };
    },
    emit(name, ...args) {
      // Copy first, so a handler that stops listening doesn't skip another.
      for (const handler of [...(handlers.get(name) ?? [])]) {
        handler(args[0]);
      }
      if (anyHandlers.size > 0) {
        // The name and the payload's type go together, as `emit`'s signature makes sure.
        const event = { name, payload: args[0] } as AnyBusEvent;
        for (const handler of [...anyHandlers]) {
          handler(event);
        }
      }
    },
  };
}

/** The app's one bus, shared by the play scene and React. Tests make their own. */
export const gameBus: EventBus = createEventBus();
