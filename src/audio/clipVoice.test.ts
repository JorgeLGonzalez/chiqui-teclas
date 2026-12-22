import { describe, expect, it } from 'vitest';
import { createEventBus, type BusEvents } from '../game/bus';
import { createClipVoice, type ClipDeps } from './clipVoice';
import { createSpeech } from './speech';
import { createAudioUnlock } from './unlock';

/** A clip is its file name; `play` records it and holds its end until `finish()`. */
function setup(options: { running?: boolean; failLoad?: boolean } = {}) {
  const played: { clip: string; volume: number; stopped: boolean }[] = [];
  const ends: (() => void)[] = [];
  const loads: string[] = [];
  const deferred: (() => void)[] = [];
  let running = options.running ?? true;
  const wakes: string[] = [];
  const deps: ClipDeps<string> = {
    voices: [
      { name: 'Mónica', lang: 'es-ES', localService: true, default: false },
      { name: 'Samantha', lang: 'en-US', localService: true, default: false },
    ],
    loadOrder: (language) => (language === 'es' ? [['es/tap.mp3', 'es/a.mp3'], ['en/a.mp3']] : [['en/a.mp3'], ['es/a.mp3']]),
    find: (lang, text) => (lang.startsWith('es') && text === 'a' ? 'es/letter-a.mp3' : null),
    load(file) {
      loads.push(file);
      return options.failLoad === true ? Promise.reject(new Error('404')) : Promise.resolve(file);
    },
    play(clip, volume, onEnded) {
      const entry = { clip, volume, stopped: false };
      played.push(entry);
      ends.push(onEnded);
      return () => {
        entry.stopped = true;
        onEnded();
      };
    },
    wake() {
      wakes.push(running ? 'running' : 'woken');
      running = true;
      return Promise.resolve(true);
    },
    defer: (run) => deferred.push(run),
  };
  const voice = createClipVoice(deps);
  const events: string[] = [];
  const listen = (name: string) => ({
    onStart: () => events.push(`${name} start`),
    onEnd: () => events.push(`${name} end`),
    onError: (error: string) => events.push(`${name} error ${error}`),
  });
  return { voice, deps, played, ends, loads, wakes, deferred, events, listen };
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('createClipVoice', () => {
  it('lists the voices that made the clips, without loading any clip', () => {
    const { voice, loads } = setup();
    expect(voice.synth.getVoices().map((v) => v.name)).toEqual(['Mónica', 'Samantha']);
    expect(loads).toEqual([]);
  });

  it('preloads a group at a time, each once the one before it is in', async () => {
    const { voice, loads } = setup();
    const done = voice.preload('es');
    expect(loads).toEqual(['es/tap.mp3', 'es/a.mp3']);
    await done;
    expect(loads).toEqual(['es/tap.mp3', 'es/a.mp3', 'en/a.mp3']);
  });

  it('goes on preloading past clips that fail', async () => {
    const { voice, loads } = setup({ failLoad: true });
    await voice.preload('en');
    expect(loads).toEqual(['en/a.mp3', 'es/a.mp3']);
  });

  it('plays the clip for the text, in the voice’s language, and reports start and end', async () => {
    const { voice, played, ends, events, listen } = setup();
    const [monica] = voice.synth.getVoices();
    voice.synth.speak(voice.utterance('a', monica ?? null, null, 0.8, listen('a')));
    await settle();
    expect(played).toEqual([{ clip: 'es/letter-a.mp3', volume: 0.8, stopped: false }]);
    expect(events).toEqual(['a start']);
    ends[0]?.();
    expect(events).toEqual(['a start', 'a end']);
  });

  it('fails with noClip for text it has no clip for, or a clip that won’t load', async () => {
    const { voice, deferred, events, listen } = setup();
    voice.synth.speak(voice.utterance('zeta', null, 'es-ES', 1, listen('zeta')));
    deferred.forEach((run) => run());
    expect(events).toEqual(['zeta error noClip']);

    const failing = setup({ failLoad: true });
    failing.voice.synth.speak(failing.voice.utterance('a', null, 'es-ES', 1, failing.listen('a')));
    await settle();
    expect(failing.events).toEqual(['a error noClip']);
  });

  it('stops what is playing on cancel, without reporting its end', async () => {
    const { voice, played, events, listen } = setup();
    voice.synth.speak(voice.utterance('a', null, 'es-ES', 1, listen('a')));
    await settle();
    voice.synth.cancel();
    expect(played[0]?.stopped).toBe(true);
    expect(events).toEqual(['a start']);
  });

  it('drops a clip still loading when cancelled', async () => {
    const { voice, played, events, listen } = setup();
    voice.synth.speak(voice.utterance('a', null, 'es-ES', 1, listen('a')));
    voice.synth.cancel();
    await settle();
    expect(played).toEqual([]);
    expect(events).toEqual([]);
  });

  it('wakes the audio for the silent unlock, and counts it as spoken once it runs', async () => {
    const { voice, wakes, played, events, listen } = setup({ running: false });
    voice.synth.speak(voice.utterance(' ', null, null, 0, listen('unlock')));
    expect(wakes).toEqual(['woken']);
    await settle();
    expect(events).toEqual(['unlock start', 'unlock end']);
    expect(played).toEqual([]);
  });
});

describe('createSpeech with the clip voice', () => {
  it('says a caught letter with its clip, through the usual queue', async () => {
    const { voice, played, ends } = setup();
    const bus = createEventBus();
    const utterances: BusEvents['utterance'][] = [];
    bus.on('utterance', (payload) => utterances.push(payload));
    const timers: (() => void)[] = [];
    const speech = createSpeech({
      synth: voice.synth,
      utterance: voice.utterance,
      bus,
      unlock: createAudioUnlock(() => new EventTarget()),
      isActivated: () => true,
      gestures: () => new EventTarget(),
      schedule(run) {
        timers.push(run);
        return () => undefined;
      },
      now: () => 0,
      warn: () => undefined,
    });
    speech.start();
    expect(speech.status('es')).toBe('ready');
    expect(speech.voices('es').map((v) => v.name)).toEqual(['Mónica']);
    speech.say('a', 'es');
    timers.shift()?.();
    await settle();
    expect(played.map((p) => p.clip)).toEqual(['es/letter-a.mp3']);
    ends[0]?.();
    expect(utterances).toEqual([
      { text: 'a', outcome: 'start', error: null },
      { text: 'a', outcome: 'end', error: null },
    ]);
  });
});
