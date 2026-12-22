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
 *   nothing is spoken, and Setup says so. Repeats in the list are dropped, and
 *   a list that comes empty after a full one is ignored (iPad Safari).
 * - **Never inside a frame.** `say` only queues; the browser is called from a
 *   timer after the current task, so a speech call that stalls (as on the
 *   owner's iPad, issue #52) can't stall the game's frame with it. Setup's
 *   "Probar" (`test`) is the exception: it speaks at once, inside its click,
 *   which is a user gesture and not a frame.
 * - **One at a time, no pile-up.** The browser gets one thing to say at a
 *   time, the next once it ends. `say` replaces whatever is waiting its turn,
 *   so fast typing never leaves a queue of letters behind; what is speaking
 *   finishes. `sayNext` (a cheer) waits behind the caught letter's name
 *   instead, and the next letter's name drops it if its turn hasn't come.
 *   Nothing is cancelled to make room, since WebKit drops an utterance handed
 *   over right after a cancel.
 * - **Give up on a failing voice.** Each thing said must start within
 *   `SPEECH.startTimeoutMs`. After `SPEECH.giveUpAfter` failures in a row
 *   (an error, or no start), the voice stops trying until the page reloads,
 *   warns, and its status is `failed`. Setup's "Probar" (`test`) tries again.
 * - **Fall back from a failing voice.** A voice that fails isn't used again
 *   on this page: the next best voice for the language speaks instead, and
 *   once none is left, an utterance with only the language tag and no voice
 *   set, which the browser speaks in its own voice for that language.
 * - **Unlock.** iPad Safari speaks only once something has been said inside a
 *   user gesture, so the shared audio unlock says a single space at volume 0,
 *   synchronously, on up to `SPEECH.unlockGestures` gestures until some
 *   speech has started. A space, not an empty string, which iOS may never
 *   start.
 * - **Debug log.** Each thing the voice is asked to say goes on the bus as a
 *   `speak` event, with the voice chosen; what became of it as `utterance`;
 *   giving up as `speechGaveUp`; and each voice list as `voices`, with
 *   its Spanish and English voices as the browser listed them. Agents can
 *   check it without hearing it.
 *
 * No React, Phaser or store here; tests pass fakes for the browser's parts.
 */
import { SPEECH } from '../config';
import { gameBus, type EventBus } from '../game/bus';
import { letterName, type Language } from '../logic/letterNames';
import type { Letter } from '../logic/letters';
import type { CheerPhrase } from '../logic/rewards';
import { chooseVoice, pickVoice, rankVoices, uniqueVoices, type VoiceInfo } from '../logic/voices';
import { parseRunParams } from '../logic/runParams';
import { pageClipVoice, type ClipUtterance } from './clipVoice';
import { audioUnlock, type AudioUnlock } from './unlock';

/** Whether a language has a voice: still waiting for the list, yes, no, or yes but it kept failing. */
export type VoiceStatus = 'loading' | 'ready' | 'none' | 'failed';

/** The parts of `speechSynthesis` used here. */
export interface SynthLike<V extends VoiceInfo, U> {
  getVoices(): readonly V[];
  speak(utterance: U): void;
  cancel(): void;
  addEventListener(type: 'voiceschanged', listener: () => void): void;
}

/** What an utterance reports back: its `start`, `end` and `error` events. */
export interface UtteranceEvents {
  onStart(): void;
  onEnd(): void;
  /** `error` is the event's error code, such as `canceled` or `synthesis-failed`. */
  onError(error: string): void;
}

export interface SpeechDeps<V extends VoiceInfo, U> {
  /** Null where the browser has no speech. */
  readonly synth: SynthLike<V, U> | null;
  /**
   * Makes an utterance of `text` in `voice` at `volume`, reporting to
   * `events`. Without a voice, `lang` alone (if any) says which language;
   * the silent unlock has neither.
   */
  readonly utterance: (text: string, voice: V | null, lang: string | null, volume: number, events: UtteranceEvents) => U;
  readonly bus: EventBus;
  readonly unlock: AudioUnlock;
  /** Whether the page has had a user gesture (`navigator.userActivation.hasBeenActive`). */
  readonly isActivated: () => boolean;
  /** Where gestures are heard: the window. */
  readonly gestures: () => EventTarget;
  /** Runs `run` after `ms`, from a timer; returns a function that cancels it. */
  readonly schedule: (run: () => void, ms: number) => () => void;
  /** Milliseconds from any fixed point: `performance.now`. */
  readonly now: () => number;
  /** Writes a warning: `console.warn`. */
  readonly warn: (message: string) => void;
}

/** The voice the parent chose for a language, by its `voiceId` (or name), or null for Automático. */
export type ChosenVoice = (language: Language) => string | null;

/** What became of something said with `test`, as Setup's "Probar" shows it. */
export interface SpeechReport {
  readonly outcome: 'start' | 'end' | 'error';
  /**
   * Why it failed: the browser's error code, `noStart` (it never started),
   * `dropped` (something else replaced it before its turn), `gaveUp`,
   * `noVoice` (no voice for the language) or `noSpeech` (no speech in this
   * browser). With an `end`, `noEnd`: it started, but the browser never said
   * it ended, so it was cut short in time. Otherwise null.
   */
  readonly error: string | null;
  /** The voice that was asked to speak, by name; null when no voice was set (only the language tag) or none was used. */
  readonly voice: string | null;
}

export interface Speech {
  /**
   * Starts loading the voices and adds the unlock. Call once, when the page
   * starts; later calls do nothing. `chosenVoice` is read each time something
   * is said; without it, the ranking always picks.
   */
  start(chosenVoice?: ChosenVoice): void;
  /**
   * Says `text` in `language` once what is speaking now ends, in place of
   * whatever else is waiting its turn, or once the voices are in if they are
   * still loading. Returns a function that stops it if it is still waiting,
   * or cuts it short if it is speaking.
   */
  say(text: string, language: Language): () => void;
  /**
   * Like `say`, but after what is being said or waiting to be said rather
   * than in place of it (a cheer after the caught letter's name). Whatever
   * `say` says next drops it if its turn hasn't come.
   */
  sayNext(text: string, language: Language): () => void;
  /**
   * Like `say`, but on a page that hasn't had a user gesture yet, where the
   * browser wouldn't let it speak, it waits for the first key press or click,
   * and speaks just after it, unless the returned function was called first.
   */
  sayWhenAllowed(text: string, language: Language): () => void;
  /**
   * Like `say`, for Setup's "Probar": call it inside the click. It speaks at
   * once, inside the gesture, when nothing else is speaking; tries again even
   * after the voice gave up; and tells `report` what became of it (start,
   * then end; or error).
   */
  test(text: string, language: Language, report: (report: SpeechReport) => void): () => void;
  status(language: Language): VoiceStatus;
  /** The device's voices for `language`, best first. The same array until the voice list changes. */
  voices(language: Language): readonly VoiceInfo[];
  /** Calls `listener` when any language's status may have changed. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

/** The gestures that let a waiting `sayWhenAllowed` speak: not a pointer down, which comes before a button's click. */
const ALLOWING_GESTURES = ['keydown', 'click'] as const;

/** One tap sends several gesture events (pointerup, touchend, click); unlock tries closer together than this count as one. */
const UNLOCK_SAME_GESTURE_MS = 1000;

/** How long `text` may go on speaking before it is cut short (`SPEECH.speakingBaseMs`). */
export function speakingTimeoutMs(text: string): number {
  return SPEECH.speakingBaseMs + SPEECH.speakingMsPerChar * [...text].length;
}

/** Error codes for an utterance the voice itself cut short with `cancel()`: not a failure. */
const CANCELLED = new Set(['canceled', 'interrupted']);

/** Something asked to be said. */
interface Request {
  readonly text: string;
  readonly language: Language;
  readonly report?: (report: SpeechReport) => void;
}

/** How something is said: in a voice, or with only a language tag (`voice` null) once every voice failed. */
interface Speaker<V> {
  readonly voice: V | null;
  readonly lang: string;
}

/** Something handed to the browser: started, or still to start, and the timer that gives up on it. */
interface Turn<V, U> {
  readonly request: Request;
  readonly voice: V | null;
  /**
   * The utterance, held while it is the browser's: WebKit can drop an
   * utterance nothing references, with its start and end events.
   */
  utterance: U | null;
  started: boolean;
  stopTimer: () => void;
}

export function createSpeech<V extends VoiceInfo, U>(deps: SpeechDeps<V, U>): Speech {
  const { synth } = deps;
  const listeners = new Set<() => void>();
  let started = false;
  let voices: readonly V[] = [];
  /** The voice list has come, or the wait for it is over. */
  let settled = synth === null;
  /** What was asked to be said while the voices load, in order; `say` replaces it all, `sayNext` adds to it. */
  let waiting: Request[] = [];
  /** What waits its turn with the browser, with the voice chosen for it, in order. */
  let queue: { readonly request: Request; readonly speaker: Speaker<V> }[] = [];
  /** Voices that failed on this page, not used again. */
  const failedVoices = new Set<V>();
  // Voices that have spoken on this page: a miss now and then (the iPad
  // drops one after a quiet spell) never takes one of these away.
  const spokenVoices = new Set<V>();
  /** What the browser has now: started, or still to start. */
  let current: Turn<V, U> | null = null;
  /** The one pending call into the browser, if any. */
  let flushTimer: (() => void) | null = null;
  /** What is speaking should be cut short at the next flush. */
  let cancelWanted = false;
  /** Just cancelled: hand over nothing until `SPEECH.cancelGapMs` has passed. */
  let resting = false;
  let failures = 0;
  let gaveUp = false;
  /** Some speech has started, so the browser has let the page speak. */
  let unlocked = false;
  let chosenVoice: ChosenVoice = () => null;
  /** `rankVoices` for each language, kept until the list changes, so `voices()` returns the same array. */
  const ranked = new Map<Language, readonly V[]>();

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  const scheduleFlush = (ms = 0) => {
    if (flushTimer !== null) return;
    flushTimer = deps.schedule(() => {
      flushTimer = null;
      resting = false;
      flush();
    }, ms);
  };

  /** Calls the browser, from a timer: cuts short what was stopped, or hands over the next thing to say. */
  const flush = () => {
    if (synth === null) return;
    if (cancelWanted) {
      cancelWanted = false;
      current?.stopTimer();
      current = null;
      synth.cancel();
      resting = true;
      scheduleFlush(SPEECH.cancelGapMs);
      return;
    }
    if (current !== null || resting || gaveUp) return;
    const next = queue.shift();
    if (next === undefined) return;
    const { voice, lang } = next.speaker;
    const turn: Turn<V, U> = { request: next.request, voice, utterance: null, started: false, stopTimer: () => undefined };
    current = turn;
    const utterance = deps.utterance(next.request.text, voice, voice === null ? lang : null, SPEECH.volume, {
      onStart: () => onStart(turn),
      onEnd: () => onEnd(turn),
      onError: (error) => onFailed(turn, error, false),
    });
    turn.utterance = utterance;
    turn.stopTimer = deps.schedule(() => onFailed(turn, 'noStart', true), SPEECH.startTimeoutMs);
    synth.speak(utterance);
  };

  const emitOutcome = (turn: Turn<V, U>, outcome: SpeechReport['outcome'], error: string | null) => {
    deps.bus.emit('utterance', { text: turn.request.text, outcome, error });
    turn.request.report?.({ outcome, error, voice: turn.voice?.name ?? null });
  };

  const onStart = (turn: Turn<V, U>) => {
    if (turn !== current || turn.started) return;
    turn.started = true;
    if (turn.voice !== null) spokenVoices.add(turn.voice);
    unlocked = true;
    failures = 0;
    turn.stopTimer();
    // If the browser never says it ended, cut it short and go on: what is
    // handed over while it is still the browser's never starts (the iPad).
    // It did speak, so it isn't a failure.
    turn.stopTimer = deps.schedule(() => {
      if (turn !== current) return;
      current = null;
      emitOutcome(turn, 'end', 'noEnd');
      cancelWanted = true;
      scheduleFlush();
    }, speakingTimeoutMs(turn.request.text));
    emitOutcome(turn, 'start', null);
  };

  const onEnd = (turn: Turn<V, U>) => {
    if (turn !== current) return;
    // WebKit ends an utterance it dropped without starting it.
    if (!turn.started) {
      onFailed(turn, 'noStart', false);
      return;
    }
    turn.stopTimer();
    current = null;
    emitOutcome(turn, 'end', null);
    scheduleFlush();
  };

  /** `stuck`: it never started in time, so it may still be in the browser's way. */
  const onFailed = (turn: Turn<V, U>, error: string, stuck: boolean) => {
    if (turn !== current) return;
    turn.stopTimer();
    current = null;
    emitOutcome(turn, 'error', error);
    if (!CANCELLED.has(error)) {
      if (turn.voice !== null && !spokenVoices.has(turn.voice)) failedVoices.add(turn.voice);
      failures += 1;
      if (failures >= SPEECH.giveUpAfter) {
        giveUp();
        return;
      }
    }
    if (stuck) cancelWanted = true;
    scheduleFlush();
  };

  const giveUp = () => {
    gaveUp = true;
    queue = [];
    deps.bus.emit('speechGaveUp', { failures });
    deps.warn(`Chiqui Teclas: the voice failed ${failures} times in a row, so it is off until the page reloads.`);
    notify();
  };

  /** Tells each of `requests`, replaced before its turn came, that it won't be said. */
  const dropAll = (requests: readonly Request[]) => {
    for (const request of requests) request.report?.({ outcome: 'error', error: 'dropped', voice: null });
  };

  /**
   * Who says something in `language`: the chosen voice, or the ranking's
   * pick, among the voices that haven't failed; once all have, the best
   * voice's language tag with no voice set. Null if the language has no voice.
   */
  const speakerFor = (language: Language): Speaker<V> | null => {
    const working = failedVoices.size === 0 ? voices : voices.filter((voice) => !failedVoices.has(voice));
    const voice = chooseVoice(working, language, chosenVoice(language));
    if (voice !== null) return { voice, lang: voice.lang };
    const best = pickVoice(voices, language);
    return best === null ? null : { voice: null, lang: best.lang };
  };

  /**
   * Queues `request`; `next` keeps what is already waiting and goes after it.
   * `now` hands it to the browser at once, in this call, if nothing else is
   * speaking: for a click, which is a gesture and not a frame.
   */
  const speakNow = (request: Request, next = false, now = false) => {
    const { text, language } = request;
    const speaker = speakerFor(language);
    deps.bus.emit('speak', {
      text,
      language,
      voice: speaker?.voice?.name ?? null,
      voiceLang: speaker?.lang ?? null,
    });
    if (synth === null || speaker === null) {
      request.report?.({ outcome: 'error', error: synth === null ? 'noSpeech' : 'noVoice', voice: null });
      return;
    }
    if (gaveUp) {
      request.report?.({ outcome: 'error', error: 'gaveUp', voice: null });
      return;
    }
    const entry = { request, speaker };
    if (!next) dropAll(queue.map((e) => e.request));
    queue = next ? [...queue, entry] : [entry];
    if (now && current === null && !resting && !cancelWanted) {
      flushTimer?.();
      flushTimer = null;
      flush();
    } else {
      scheduleFlush();
    }
  };

  const status = (language: Language): VoiceStatus => {
    if (pickVoice(voices, language) !== null) return gaveUp ? 'failed' : 'ready';
    return settled ? 'none' : 'loading';
  };

  /** Takes the browser's current list; says what was waiting once its language is decided. */
  const update = (done: boolean) => {
    if (synth !== null) {
      const listed = synth.getVoices();
      const list = uniqueVoices(listed);
      // iPad Safari can list no voices for a moment as its list changes:
      // keep the last full list then, so Setup's warning doesn't flicker.
      if (list.length > 0 || voices.length === 0) voices = list;
      deps.bus.emit('voices', {
        listed: listed.length,
        count: list.length,
        voices: listed
          .filter((voice) => /^(es|en)([-_]|$)/i.test(voice.lang))
          .map((voice) => `${voice.name}|${voice.lang}|${voice.voiceURI ?? ''}`),
      });
    }
    ranked.clear();
    if (done || voices.length > 0) settled = true;
    const ready = waiting.filter((request) => status(request.language) !== 'loading');
    if (ready.length > 0) {
      waiting = waiting.filter((request) => !ready.includes(request));
      ready.forEach((request, i) => speakNow(request, i > 0));
    }
    notify();
  };

  const say = (request: Request, next = false, now = false): (() => void) => {
    if (status(request.language) === 'loading') {
      if (!next) dropAll(waiting);
      waiting = next ? [...waiting, request] : [request];
      return () => {
        waiting = waiting.filter((r) => r !== request);
      };
    }
    speakNow(request, next, now);
    return () => {
      queue = queue.filter((entry) => entry.request !== request);
      if (current?.request === request) {
        cancelWanted = true;
        scheduleFlush();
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
      let tries = 0;
      let lastTry = -Infinity;
      let unlockUtterance: U | null = null;
      const unlockEvents: UtteranceEvents = {
        onStart: () => {
          unlocked = true;
        },
        onEnd: () => undefined,
        onError: () => undefined,
      };
      // Synchronous, inside the gesture: that is what iPad Safari needs.
      deps.unlock.add(() => {
        if (unlocked || gaveUp) return true;
        if (deps.now() - lastTry < UNLOCK_SAME_GESTURE_MS) return false;
        lastTry = deps.now();
        tries += 1;
        // Held until the next try, so its start event can still come.
        unlockUtterance = deps.utterance(' ', null, null, 0, unlockEvents);
        synth.speak(unlockUtterance);
        return tries >= SPEECH.unlockGestures;
      });
    },
    say: (text, language) => say({ text, language }),
    sayNext: (text, language) => say({ text, language }, true),
    sayWhenAllowed(text, language) {
      if (deps.isActivated()) return say({ text, language });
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
          stopSaying = say({ text, language });
        }, 0);
      }
      for (const name of ALLOWING_GESTURES) target.addEventListener(name, onGesture);
      return () => {
        stopListening();
        cancelTimer?.();
        stopSaying?.();
      };
    },
    test(text, language, report) {
      if (gaveUp) {
        gaveUp = false;
        failures = 0;
        notify();
      }
      return say({ text, language, report }, false, true);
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
 * timing is off. It says it in place of whatever is waiting its turn, such as
 * the name of a letter caught just before the mashing was noticed. Returns a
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
 * waiting; the phrase goes behind it, and the next letter's name drops the
 * phrase if its turn hasn't come. A level-up says "¡Nivel N!" the same way
 * (SPEC: Rewards, Level-up celebration), in place of its hit's cheer: one
 * celebration, not two. Returns a function that stops it.
 */
export function speakCheers(
  bus: EventBus,
  settings: () => VoiceSettings,
  speech: Pick<Speech, 'sayNext'>,
  phraseText: (phrase: CheerPhrase, language: Language) => string,
  levelText: (level: number, language: Language) => string,
): () => void {
  // A level-up comes after its hit and before the hit's cheer.
  let leveledUp = false;
  return bus.onAny((event) => {
    if (event.name === 'hit') leveledUp = false;
    if (event.name !== 'cheer' && event.name !== 'levelUp') return;
    const { language, voiceTiming } = settings();
    if (event.name === 'levelUp') {
      leveledUp = true;
      if (voiceTiming === 'onCatch') speech.sayNext(levelText(event.payload.level, language), language);
      return;
    }
    if (leveledUp) {
      leveledUp = false;
      return;
    }
    if (voiceTiming === 'onCatch') speech.sayNext(phraseText(event.payload.phrase, language), language);
  });
}

/** What the page's voice needs besides the speech itself. */
const pageDeps = {
  bus: gameBus,
  unlock: audioUnlock,
  isActivated: () => ('userActivation' in navigator ? navigator.userActivation.hasBeenActive : true),
  gestures: () => window,
  schedule(run: () => void, ms: number) {
    const id = window.setTimeout(run, ms);
    return () => window.clearTimeout(id);
  },
  now: () => performance.now(),
  warn: (message: string) => console.warn(message),
};

/** The browser's own speech (`?voice=tts`). */
function browserSpeech(): Speech {
  return createSpeech<SpeechSynthesisVoice, SpeechSynthesisUtterance>({
    ...pageDeps,
    synth: typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null,
    utterance(text, voice, lang, volume, events) {
      const utterance = new SpeechSynthesisUtterance(text);
      if (voice !== null) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else if (lang !== null) {
        utterance.lang = lang;
      }
      utterance.rate = SPEECH.rate;
      utterance.pitch = SPEECH.pitch;
      utterance.volume = volume;
      utterance.addEventListener('start', () => events.onStart());
      utterance.addEventListener('end', () => events.onEnd());
      utterance.addEventListener('error', (event) => events.onError(event.error));
      return utterance;
    },
  });
}

interface PageVoice {
  readonly speech: Speech;
  /** Loads what the voice needs ahead of time, `language`'s first. */
  preload(language: Language): void;
}

/** The recorded voice (`clipVoice.ts`), the default. */
function clipSpeech(): PageVoice {
  const clips = pageClipVoice();
  return {
    speech: createSpeech<VoiceInfo, ClipUtterance>({ ...pageDeps, synth: clips.synth, utterance: clips.utterance }),
    preload: (language) => void clips.preload(language),
  };
}

const pageVoice: PageVoice =
  typeof window !== 'undefined' && parseRunParams(window.location.search).params.voice === 'tts'
    ? { speech: browserSpeech(), preload: () => undefined }
    : clipSpeech();

/** The page's voice: the recorded clips, or the browser's speech with `?voice=tts`. Tests make their own. */
export const speech: Speech = pageVoice.speech;

/**
 * Loads the recorded clips ahead of time, `language`'s first (SPEC: Loading).
 * `main.tsx` calls it once the fonts are in, so the clips don't slow the first
 * screen. Nothing to load with `?voice=tts`.
 */
export const preloadVoice = (language: Language): void => pageVoice.preload(language);
