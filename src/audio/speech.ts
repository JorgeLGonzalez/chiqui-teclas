/**
 * The voice (SPEC: Audio, Spoken letters; Screens, Title). Says a caught
 * letter's name and the Title's "Press Space to play" with the browser's own
 * speech (`speechSynthesis`), in the voice the parent chose in Setup when the
 * device has it, otherwise the best voice installed for the language.
 *
 * - **Voices load late.** Chrome lists them a moment after the page loads and
 *   says so with `voiceschanged`. Until they come, or `SPEECH.voicesTimeoutMs`
 *   passes, a language's status is `loading`, and something asked to be said
 *   then waits for them. After that, a language without a voice is `none`:
 *   nothing is spoken, and Setup says so.
 * - **No pile-up.** Speech that hasn't started yet is cancelled when something
 *   new is said, so fast typing never leaves a queue of letters behind. A
 *   cheer is the one exception: `sayNext` waits behind the caught letter's
 *   name instead, and the next letter's name cancels it if it hasn't started.
 * - **Unlock.** iPad Safari speaks only once something has been said inside a
 *   user gesture, so the shared audio unlock says nothing, silently, on each
 *   gesture until the page has had one.
 * - **Debug log.** Each thing the voice is asked to say goes on the bus as a
 *   `speak` event, with the voice chosen, so agents can check it without
 *   hearing it.
 *
 * No React, Phaser or store here; tests pass fakes for the browser's parts.
 */
import { SPEECH } from '../config';
import { gameBus, type EventBus } from '../game/bus';
import { letterName, type Language } from '../logic/letterNames';
import type { Letter } from '../logic/letters';
import type { CheerPhrase } from '../logic/rewards';
import { chooseVoice, pickVoice, rankVoices, type VoiceInfo } from '../logic/voices';
import { audioUnlock, type AudioUnlock } from './unlock';

/** Whether a language has a voice: still waiting for the list, yes, or no. */
export type VoiceStatus = 'loading' | 'ready' | 'none';

/** The parts of `speechSynthesis` used here. */
export interface SynthLike<V extends VoiceInfo, U> {
  getVoices(): readonly V[];
  speak(utterance: U): void;
  cancel(): void;
  /** Something is queued that hasn't started speaking yet. */
  readonly pending: boolean;
  addEventListener(type: 'voiceschanged', listener: () => void): void;
}

export interface SpeechDeps<V extends VoiceInfo, U> {
  /** Null where the browser has no speech. */
  readonly synth: SynthLike<V, U> | null;
  /** Makes an utterance of `text` in `voice` (none for the silent unlock) at `volume`. */
  readonly utterance: (text: string, voice: V | null, volume: number) => U;
  readonly bus: EventBus;
  readonly unlock: AudioUnlock;
  /** Whether the page has had a user gesture (`navigator.userActivation.hasBeenActive`). */
  readonly isActivated: () => boolean;
  /** Where gestures are heard: the window. */
  readonly gestures: () => EventTarget;
  /** Runs `run` after `ms`; returns a function that cancels it. */
  readonly schedule: (run: () => void, ms: number) => () => void;
}

/** The voice the parent chose for a language, by name, or null for Automático. */
export type ChosenVoice = (language: Language) => string | null;

export interface Speech {
  /**
   * Starts loading the voices and adds the unlock. Call once, when the page
   * starts; later calls do nothing. `chosenVoice` is read each time something
   * is said; without it, the ranking always picks.
   */
  start(chosenVoice?: ChosenVoice): void;
  /**
   * Says `text` in `language` now, or once the voices are in if they are
   * still loading. Returns a function that stops it if it is still waiting or
   * still the last thing said.
   */
  say(text: string, language: Language): () => void;
  /**
   * Like `say`, but after what is being said or waiting to be said rather
   * than in place of it (a cheer after the caught letter's name). Whatever
   * `say` says next cancels it if it hasn't started.
   */
  sayNext(text: string, language: Language): () => void;
  /**
   * Like `say`, but on a page that hasn't had a user gesture yet, where the
   * browser wouldn't let it speak, it waits for the first key press or click,
   * and speaks just after it, unless the returned function was called first.
   */
  sayWhenAllowed(text: string, language: Language): () => void;
  status(language: Language): VoiceStatus;
  /** The device's voices for `language`, best first. The same array until the voice list changes. */
  voices(language: Language): readonly VoiceInfo[];
  /** Calls `listener` when any language's status may have changed. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

/** The gestures that let a waiting `sayWhenAllowed` speak: not a pointer down, which comes before a button's click. */
const ALLOWING_GESTURES = ['keydown', 'click'] as const;

export function createSpeech<V extends VoiceInfo, U>(deps: SpeechDeps<V, U>): Speech {
  const { synth } = deps;
  const listeners = new Set<() => void>();
  let started = false;
  let voices: readonly V[] = [];
  /** The voice list has come, or the wait for it is over. */
  let settled = synth === null;
  /** What was asked to be said while the voices load, in order; `say` replaces it all, `sayNext` adds to it. */
  let waiting: { readonly text: string; readonly language: Language }[] = [];
  let current: U | null = null;
  let chosenVoice: ChosenVoice = () => null;
  /** `rankVoices` for each language, kept until the list changes, so `voices()` returns the same array. */
  const ranked = new Map<Language, readonly V[]>();

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  /** Says `text` now; `queue` keeps what is already queued and goes after it. */
  const speakNow = (text: string, language: Language, queue = false): U | null => {
    const voice = chooseVoice(voices, language, chosenVoice(language));
    deps.bus.emit('speak', { text, language, voice: voice?.name ?? null, voiceLang: voice?.lang ?? null });
    if (synth === null || voice === null) return null;
    // Cancelling also stops what is speaking now, but only when something is
    // queued behind it: that queue is what must not pile up.
    if (!queue && synth.pending) synth.cancel();
    const utterance = deps.utterance(text, voice, SPEECH.volume);
    current = utterance;
    synth.speak(utterance);
    return utterance;
  };

  const status = (language: Language): VoiceStatus => {
    if (pickVoice(voices, language) !== null) return 'ready';
    return settled ? 'none' : 'loading';
  };

  /** Takes the browser's current list; says what was waiting once its language is decided. */
  const update = (done: boolean) => {
    if (synth !== null) voices = synth.getVoices();
    ranked.clear();
    if (done || voices.length > 0) settled = true;
    const ready = waiting.filter((request) => status(request.language) !== 'loading');
    if (ready.length > 0) {
      waiting = waiting.filter((request) => !ready.includes(request));
      ready.forEach(({ text, language }, i) => speakNow(text, language, i > 0));
    }
    notify();
  };

  const say = (text: string, language: Language, queue = false): (() => void) => {
    if (status(language) === 'loading') {
      const request = { text, language };
      waiting = queue ? [...waiting, request] : [request];
      return () => {
        waiting = waiting.filter((r) => r !== request);
      };
    }
    const utterance = speakNow(text, language, queue);
    return () => {
      if (utterance !== null && current === utterance && synth !== null) {
        synth.cancel();
        current = null;
      }
    };
  };

  return {
    start(chosen) {
      if (started) return;
      started = true;
      if (chosen !== undefined) chosenVoice = chosen;
      if (synth === null) return;
      synth.addEventListener('voiceschanged', () => update(false));
      update(false);
      if (!settled) deps.schedule(() => update(true), SPEECH.voicesTimeoutMs);
      deps.unlock.add(() => {
        synth.speak(deps.utterance('', null, 0));
        return deps.isActivated();
      });
    },
    say: (text, language) => say(text, language),
    sayNext: (text, language) => say(text, language, true),
    sayWhenAllowed(text, language) {
      if (deps.isActivated()) return say(text, language);
      const target = deps.gestures();
      let cancelTimer: (() => void) | null = null;
      let stopSaying: (() => void) | null = null;
      const stopListening = () => {
        for (const name of ALLOWING_GESTURES) target.removeEventListener(name, onGesture);
      };
      // Just after the gesture, so a Space that starts the game, and takes the
      // Title away, cancels this first.
      function onGesture() {
        stopListening();
        cancelTimer = deps.schedule(() => {
          cancelTimer = null;
          stopSaying = say(text, language);
        }, 0);
      }
      for (const name of ALLOWING_GESTURES) target.addEventListener(name, onGesture);
      return () => {
        stopListening();
        cancelTimer?.();
        stopSaying?.();
      };
    },
    status,
    voices(language) {
      let list = ranked.get(language);
      if (list === undefined) {
        list = rankVoices(voices, language);
        ranked.set(language, list);
      }
      return list;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** What the voice needs to know when a letter is caught: the Setup's language and voice timing. */
export interface VoiceSettings {
  readonly language: Language;
  readonly voiceTiming: 'off' | 'onCatch';
}

/**
 * Says each caught letter's name, from the letter-name table, unless the voice
 * timing is off. Settings are read at each hit; they can't change mid-game.
 * Returns a function that stops it.
 *
 * It hears hits with `onAny`, which runs after the hit's own listeners and
 * the debug log, when that was installed first (as `main.tsx` does), so the
 * log shows each `hit` before the `speak` it causes.
 */
export function speakCaughtLetters(bus: EventBus, settings: () => VoiceSettings, speech: Pick<Speech, 'say'>): () => void {
  return bus.onAny((event) => {
    if (event.name !== 'hit') return;
    const letter: Letter = event.payload.letter;
    const { language, voiceTiming } = settings();
    if (voiceTiming === 'onCatch') speech.say(letterName(letter, language), language);
  });
}

/**
 * Says "¡Despacio!" / "Slow down!" (`slowDown` in the string table) when key
 * mashing starts a calm down (SPEC: Mechanics, Key mashing), unless the voice
 * timing is off. It says it in place of whatever is being said, such as the
 * name of a letter caught just before the mashing was noticed. Returns a
 * function that stops it.
 */
export function speakCalmDowns(
  bus: EventBus,
  settings: () => VoiceSettings,
  speech: Pick<Speech, 'say'>,
  slowDownText: (language: Language) => string,
): () => void {
  return bus.onAny((event) => {
    if (event.name !== 'calmDown') return;
    const { language, voiceTiming } = settings();
    if (voiceTiming === 'onCatch') speech.say(slowDownText(language), language);
  });
}

/**
 * Says each cheer's phrase, from the string table, after the caught letter's
 * name (SPEC: Rewards, Cheer every 10 hits), unless the voice timing is off.
 * The scene emits `cheer` just after the hit, so the name is already said or
 * waiting; the phrase goes behind it, and the next letter's name cancels the
 * phrase if it hasn't started. Returns a function that stops it.
 */
export function speakCheers(
  bus: EventBus,
  settings: () => VoiceSettings,
  speech: Pick<Speech, 'sayNext'>,
  phraseText: (phrase: CheerPhrase, language: Language) => string,
): () => void {
  return bus.onAny((event) => {
    if (event.name !== 'cheer') return;
    const { language, voiceTiming } = settings();
    if (voiceTiming === 'onCatch') speech.sayNext(phraseText(event.payload.phrase, language), language);
  });
}

/** The page's voice. Tests make their own. */
export const speech: Speech = createSpeech<SpeechSynthesisVoice, SpeechSynthesisUtterance>({
  synth: typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null,
  utterance(text, voice, volume) {
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice !== null) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.rate = SPEECH.rate;
    utterance.pitch = SPEECH.pitch;
    utterance.volume = volume;
    return utterance;
  },
  bus: gameBus,
  unlock: audioUnlock,
  isActivated: () => ('userActivation' in navigator ? navigator.userActivation.hasBeenActive : true),
  gestures: () => window,
  schedule(run, ms) {
    const id = window.setTimeout(run, ms);
    return () => window.clearTimeout(id);
  },
});
