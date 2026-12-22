/**
 * The recorded voice as a stand-in for the browser's speech (SPEC: Audio,
 * Spoken letters): `createSpeech` gets this in place of `speechSynthesis`, so
 * its queue, timeouts, unlock, Probar and debug log work the same, and plays
 * the clip for each thing said (`voiceClips.ts`) through Web Audio.
 *
 * - Its voices are the ones that made the clips, one a language.
 * - The silent unlock (a space at volume 0, inside a gesture) wakes the audio
 *   context there instead, and counts as started once it runs.
 * - Text with no clip fails with `noClip`, as a voice that can't speak does.
 *
 * Web Audio itself is behind `ClipDeps`, so tests pass fakes.
 */
import type { Language } from '../logic/letterNames.ts';
import type { VoiceInfo } from '../logic/voices.ts';
import { sharedAudioContext } from './audioContext.ts';
import type { SynthLike, UtteranceEvents } from './speech.ts';
import { CLIP_VOICES, clipFile, clipLoadOrder, findClip } from './voiceClips.ts';

/** Something to say, as `createSpeech` hands it over. */
export interface ClipUtterance {
  readonly text: string;
  /** The voice's language tag, such as `es-ES`, or null for the silent unlock. */
  readonly lang: string | null;
  readonly volume: number;
  readonly events: UtteranceEvents;
}

export interface ClipDeps<B> {
  /** The voices that made the clips. */
  readonly voices: readonly VoiceInfo[];
  /** Every clip's file, in groups: each group is loaded once the one before it is in. */
  loadOrder(language: Language): readonly (readonly string[])[];
  /** The clip's file for `text` in the language of `lang`, or null if there is none. */
  find(lang: string, text: string): string | null;
  /** Loads and decodes a clip (the same promise each time for a file). */
  load(file: string): Promise<B>;
  /**
   * Plays a decoded clip at `volume`, calling `onEnded` when it has played.
   * Returns a function that stops it (and then `onEnded` may still be called).
   */
  play(clip: B, volume: number, onEnded: () => void): () => void;
  /** Wakes the audio; resolves true once it runs. Called inside a gesture for the unlock. */
  wake(): Promise<boolean>;
  /** Runs `run` after the current task. */
  defer(run: () => void): void;
}

export interface ClipVoice {
  readonly synth: SynthLike<VoiceInfo, ClipUtterance>;
  utterance(text: string, voice: VoiceInfo | null, lang: string | null, volume: number, events: UtteranceEvents): ClipUtterance;
  /**
   * Loads every clip ahead of time, `language`'s first, so each plays at once.
   * A clip said before its turn is loaded then. Never rejects: a clip that
   * fails is tried again when it is said.
   */
  preload(language: Language): Promise<void>;
}

export function createClipVoice<B>(deps: ClipDeps<B>): ClipVoice {
  /** What is playing or loading now; anything else that reports back is stale. */
  let current: object | null = null;
  let stopCurrent: () => void = () => undefined;

  const speak = (utterance: ClipUtterance) => {
    const { events } = utterance;
    if (utterance.text.trim() === '') {
      // The silent unlock, inside a gesture: wake the audio here.
      deps.wake().then(
        (running) => {
          if (!running) return;
          events.onStart();
          events.onEnd();
        },
        () => undefined,
      );
      return;
    }
    const file = utterance.lang === null ? null : deps.find(utterance.lang, utterance.text);
    if (file === null) {
      deps.defer(() => events.onError('noClip'));
      return;
    }
    const turn = {};
    current = turn;
    deps.load(file).then(
      (clip) => {
        if (current !== turn) return;
        // Not inside a gesture, but the audio was unlocked by one before.
        deps.wake().catch(() => undefined);
        stopCurrent = deps.play(clip, utterance.volume, () => {
          if (current !== turn) return;
          current = null;
          events.onEnd();
        });
        events.onStart();
      },
      () => {
        if (current !== turn) return;
        current = null;
        events.onError('noClip');
      },
    );
  };

  return {
    synth: {
      getVoices: () => deps.voices,
      speak,
      cancel() {
        current = null;
        const stop = stopCurrent;
        stopCurrent = () => undefined;
        stop();
      },
      // The voices are known from the start; the list never changes.
      addEventListener: () => undefined,
    },
    utterance: (text, voice, lang, volume, events) => ({ text, lang: voice?.lang ?? lang, volume, events }),
    async preload(language) {
      for (const group of deps.loadOrder(language)) {
        await Promise.allSettled(group.map((file) => deps.load(file)));
      }
    },
  };
}

/** The page's clip voice: the clips in `public/voice/`, played through the shared audio context. */
export function pageClipVoice(): ClipVoice {
  const cache = new Map<string, Promise<AudioBuffer>>();
  const languageOf = (lang: string): Language | null => {
    const code = lang.slice(0, 2).toLowerCase();
    return code === 'es' || code === 'en' ? code : null;
  };
  return createClipVoice<AudioBuffer>({
    voices: (Object.keys(CLIP_VOICES) as Language[]).map((language) => ({
      ...CLIP_VOICES[language],
      localService: true,
      default: false,
      voiceURI: `clip:${CLIP_VOICES[language].lang}`,
    })),
    loadOrder: (language) => clipLoadOrder(language).map((group) => group.map(clipFile)),
    find(lang, text) {
      const language = languageOf(lang);
      const clip = language === null ? null : findClip(language, text);
      return clip === null ? null : clipFile(clip);
    },
    load(file) {
      let clip = cache.get(file);
      if (clip === undefined) {
        const context = sharedAudioContext();
        clip =
          context === null
            ? Promise.reject(new Error('No Web Audio'))
            : fetch(`${import.meta.env.BASE_URL}voice/${file}`)
                .then((response) => {
                  if (!response.ok) throw new Error(`${file}: ${response.status}`);
                  return response.arrayBuffer();
                })
                .then((data) => context.decodeAudioData(data));
        // A failed load is tried again next time.
        clip.catch(() => cache.delete(file));
        cache.set(file, clip);
      }
      return clip;
    },
    play(clip, volume, onEnded) {
      const context = sharedAudioContext();
      if (context === null) {
        onEnded();
        return () => undefined;
      }
      const source = context.createBufferSource();
      source.buffer = clip;
      const gain = context.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      source.addEventListener('ended', onEnded);
      source.start();
      return () => source.stop();
    },
    wake() {
      const context = sharedAudioContext();
      if (context === null) return Promise.resolve(false);
      if (context.state === 'running') return Promise.resolve(true);
      return context.resume().then(
        () => context.state === 'running',
        () => false,
      );
    },
    defer(run) {
      window.setTimeout(run, 0);
    },
  });
}
