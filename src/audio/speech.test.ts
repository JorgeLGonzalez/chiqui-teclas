import { describe, expect, it, vi } from 'vitest';
import { SPEECH } from '../config';
import { createEventBus, type BusEvents } from '../game/bus';
import type { VoiceInfo } from '../logic/voices';
import { createSpeech, speakCalmDowns, speakCaughtLetters, speakCheers, type SpeechDeps, type SynthLike } from './speech';
import { createAudioUnlock } from './unlock';

interface FakeUtterance {
  readonly text: string;
  readonly voice: VoiceInfo | null;
  readonly volume: number;
}

class FakeSynth implements SynthLike<VoiceInfo, FakeUtterance> {
  voices: VoiceInfo[] = [];
  spoken: FakeUtterance[] = [];
  pending = false;
  cancels = 0;
  readonly #listeners: (() => void)[] = [];

  getVoices() {
    return this.voices;
  }
  speak(utterance: FakeUtterance) {
    this.spoken.push(utterance);
  }
  cancel() {
    this.cancels += 1;
    this.pending = false;
  }
  addEventListener(_type: 'voiceschanged', listener: () => void) {
    this.#listeners.push(listener);
  }
  /** The browser's voices arrive. */
  load(voices: VoiceInfo[]) {
    this.voices = voices;
    for (const listener of this.#listeners) listener();
  }
}

const PAULINA: VoiceInfo = { name: 'Paulina', lang: 'es-MX', localService: true, default: false };
const SAMANTHA: VoiceInfo = { name: 'Samantha', lang: 'en-US', localService: true, default: true };

function setup({ voices = [PAULINA, SAMANTHA], activated = true, synth = new FakeSynth() as FakeSynth | null } = {}) {
  if (synth !== null) synth.voices = voices;
  const bus = createEventBus();
  const said: BusEvents['speak'][] = [];
  bus.on('speak', (event) => said.push(event));
  const gestures = new EventTarget();
  const timers: { run: () => void; ms: number; cancelled: boolean }[] = [];
  const state = { activated };
  const deps: SpeechDeps<VoiceInfo, FakeUtterance> = {
    synth,
    utterance: (text, voice, volume) => ({ text, voice, volume }),
    bus,
    unlock: createAudioUnlock(() => gestures),
    isActivated: () => state.activated,
    gestures: () => gestures,
    schedule(run, ms) {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  };
  const speech = createSpeech(deps);
  const runTimers = () => {
    for (const timer of timers.splice(0)) if (!timer.cancelled) timer.run();
  };
  return { speech, synth, bus, said, gestures, timers, runTimers, state };
}

describe('createSpeech', () => {
  it('says text in the best voice for the language and logs it', () => {
    const { speech, synth, said } = setup();
    speech.start();
    speech.say('be', 'es');
    speech.say('bee', 'en');
    expect(synth?.spoken.map((u) => [u.text, u.voice?.name, u.volume])).toEqual([
      ['be', 'Paulina', SPEECH.volume],
      ['bee', 'Samantha', SPEECH.volume],
    ]);
    expect(said).toEqual([
      { text: 'be', language: 'es', voice: 'Paulina', voiceLang: 'es-MX' },
      { text: 'bee', language: 'en', voice: 'Samantha', voiceLang: 'en-US' },
    ]);
  });

  it('says it in the chosen voice when the device has it, and logs that voice', () => {
    const monica: VoiceInfo = { name: 'Mónica', lang: 'es-ES', localService: true, default: false };
    const { speech, synth, said } = setup({ voices: [PAULINA, monica, SAMANTHA] });
    const chosen: Record<'es' | 'en', string | null> = { es: 'Mónica', en: null };
    speech.start((language) => chosen[language]);
    speech.say('bé', 'es');
    speech.say('bee', 'en');
    chosen.es = null;
    speech.say('ve', 'es');
    expect(synth?.spoken.map((u) => [u.text, u.voice?.name])).toEqual([
      ['bé', 'Mónica'],
      ['bee', 'Samantha'],
      ['ve', 'Paulina'],
    ]);
    expect(said[0]).toEqual({ text: 'bé', language: 'es', voice: 'Mónica', voiceLang: 'es-ES' });
  });

  it('uses the ranking’s pick when the chosen voice is missing on this device', () => {
    const { speech, synth, said } = setup();
    speech.start(() => 'Google español');
    speech.say('bé', 'es');
    expect(synth?.spoken.map((u) => u.voice?.name)).toEqual(['Paulina']);
    expect(said[0]?.voice).toBe('Paulina');
  });

  it('lists the language’s voices best first, the same array until the list changes', () => {
    const monica: VoiceInfo = { name: 'Mónica', lang: 'es-ES', localService: true, default: false };
    const { speech, synth } = setup({ voices: [] });
    speech.start();
    expect(speech.voices('es')).toEqual([]);
    synth?.load([monica, SAMANTHA, PAULINA]);
    const list = speech.voices('es');
    expect(list).toEqual([PAULINA, monica]);
    expect(speech.voices('es')).toBe(list);
    expect(speech.voices('en')).toEqual([SAMANTHA]);
    synth?.load([monica]);
    expect(speech.voices('es')).toEqual([monica]);
  });

  it('cancels speech that has not started before saying something new', () => {
    const { speech, synth } = setup();
    speech.start();
    speech.say('a', 'es');
    expect(synth?.cancels).toBe(0);
    if (synth) synth.pending = true;
    speech.say('be', 'es');
    expect(synth?.cancels).toBe(1);
    expect(synth?.spoken.map((u) => u.text)).toEqual(['a', 'be']);
  });

  describe('sayNext', () => {
    it('goes after what is queued instead of cancelling it', () => {
      const { speech, synth } = setup();
      speech.start();
      speech.say('a', 'es');
      if (synth) synth.pending = true;
      speech.sayNext('¡Muy bien!', 'es');
      expect(synth?.cancels).toBe(0);
      expect(synth?.spoken.map((u) => u.text)).toEqual(['a', '¡Muy bien!']);
    });

    it('is cancelled by the next say if it has not started', () => {
      const { speech, synth } = setup();
      speech.start();
      speech.say('a', 'es');
      if (synth) synth.pending = true;
      speech.sayNext('¡Muy bien!', 'es');
      speech.say('be', 'es');
      expect(synth?.cancels).toBe(1);
      expect(synth?.spoken.map((u) => u.text)).toEqual(['a', '¡Muy bien!', 'be']);
    });

    it('waits behind a request still waiting for voices, and both are said in order', () => {
      const { speech, synth } = setup({ voices: [] });
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      synth?.load([PAULINA]);
      expect(synth?.spoken.map((u) => u.text)).toEqual(['a', '¡Muy bien!']);
      // The second goes behind the first, not in place of it.
      expect(synth?.cancels).toBe(0);
    });

    it('is dropped from the wait by the next say', () => {
      const { speech, synth } = setup({ voices: [] });
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      speech.say('be', 'es');
      synth?.load([PAULINA]);
      expect(synth?.spoken.map((u) => u.text)).toEqual(['be']);
    });
  });

  it('waits for voiceschanged before speaking, then says the latest request', () => {
    const { speech, synth, said } = setup({ voices: [] });
    speech.start();
    expect(speech.status('es')).toBe('loading');
    speech.say('a', 'es');
    speech.say('be', 'es');
    expect(said).toEqual([]);
    synth?.load([PAULINA]);
    expect(speech.status('es')).toBe('ready');
    expect(synth?.spoken.map((u) => u.text)).toEqual(['be']);
  });

  it('decides a language has no voice once the list comes without one', () => {
    const { speech, synth, said } = setup({ voices: [] });
    const changed = vi.fn();
    speech.subscribe(changed);
    speech.start();
    synth?.load([SAMANTHA]);
    expect(changed).toHaveBeenCalled();
    expect(speech.status('es')).toBe('none');
    expect(speech.status('en')).toBe('ready');
    speech.say('be', 'es');
    expect(said).toEqual([{ text: 'be', language: 'es', voice: null, voiceLang: null }]);
    expect(synth?.spoken).toEqual([]);
  });

  it('gives up waiting after the timeout and says nothing, but logs it', () => {
    const { speech, said, timers, runTimers } = setup({ voices: [] });
    speech.start();
    speech.say('be', 'es');
    expect(timers.map((t) => t.ms)).toEqual([SPEECH.voicesTimeoutMs]);
    runTimers();
    expect(speech.status('es')).toBe('none');
    expect(said).toEqual([{ text: 'be', language: 'es', voice: null, voiceLang: null }]);
  });

  it('still takes voices that come after the timeout', () => {
    const { speech, synth, runTimers } = setup({ voices: [] });
    speech.start();
    runTimers();
    synth?.load([PAULINA]);
    expect(speech.status('es')).toBe('ready');
  });

  it('has no voice at all without speech in the browser', () => {
    const { speech, said } = setup({ synth: null });
    speech.start();
    expect(speech.status('es')).toBe('none');
    speech.say('be', 'es');
    expect(said).toEqual([{ text: 'be', language: 'es', voice: null, voiceLang: null }]);
  });

  it('is loading before it starts', () => {
    const { speech } = setup({ voices: [] });
    expect(speech.status('en')).toBe('loading');
  });

  it('stops what it said if it is still the last thing said', () => {
    const { speech, synth } = setup();
    speech.start();
    const stop = speech.say('Presiona Espacio para jugar', 'es');
    stop();
    expect(synth?.cancels).toBe(1);

    const stopOld = speech.say('one', 'es');
    speech.say('two', 'es');
    stopOld();
    expect(synth?.cancels).toBe(1);
  });

  it('forgets a request still waiting for voices when stopped', () => {
    const { speech, synth } = setup({ voices: [] });
    speech.start();
    speech.say('a', 'es')();
    synth?.load([PAULINA]);
    expect(synth?.spoken).toEqual([]);
  });

  it('unlocks by saying nothing, silently, on each gesture until the page has had one', () => {
    const { speech, synth, gestures, state } = setup({ activated: false });
    speech.start();
    gestures.dispatchEvent(new Event('keydown'));
    expect(synth?.spoken).toEqual([{ text: '', voice: null, volume: 0 }]);
    state.activated = true;
    gestures.dispatchEvent(new Event('click'));
    gestures.dispatchEvent(new Event('click'));
    expect(synth?.spoken).toHaveLength(2);
  });

  it('starts only once', () => {
    const { speech, synth, gestures } = setup({ activated: false });
    speech.start();
    speech.start();
    gestures.dispatchEvent(new Event('keydown'));
    expect(synth?.spoken).toHaveLength(1);
  });

  describe('sayWhenAllowed', () => {
    it('says it now on a page that has had a gesture', () => {
      const { speech, said } = setup();
      speech.start();
      speech.sayWhenAllowed('Press Space to play', 'en');
      expect(said.map((s) => s.text)).toEqual(['Press Space to play']);
    });

    it('otherwise says it just after the first key press or click', () => {
      const { speech, said, gestures, runTimers } = setup({ activated: false });
      speech.start();
      speech.sayWhenAllowed('Press Space to play', 'en');
      gestures.dispatchEvent(new Event('mousedown'));
      runTimers();
      expect(said).toEqual([]);
      gestures.dispatchEvent(new Event('keydown'));
      expect(said).toEqual([]);
      runTimers();
      expect(said.map((s) => s.text)).toEqual(['Press Space to play']);
      gestures.dispatchEvent(new Event('click'));
      runTimers();
      expect(said).toHaveLength(1);
    });

    it('says nothing if stopped before the gesture or just after it', () => {
      const { speech, said, gestures, runTimers } = setup({ activated: false });
      speech.start();
      speech.sayWhenAllowed('Press Space to play', 'en')();
      gestures.dispatchEvent(new Event('keydown'));
      runTimers();
      const stop = speech.sayWhenAllowed('Press Space to play', 'en');
      gestures.dispatchEvent(new Event('keydown'));
      stop();
      runTimers();
      expect(said).toEqual([]);
    });
  });
});

describe('speakCaughtLetters', () => {
  it('says the caught letter’s name in the language chosen', () => {
    const bus = createEventBus();
    const say = vi.fn(() => () => undefined);
    const settings = { language: 'es' as 'es' | 'en', voiceTiming: 'onCatch' as 'off' | 'onCatch' };
    speakCaughtLetters(bus, () => settings, { say });
    bus.emit('hit', { letter: 'W', score: 1 });
    settings.language = 'en';
    bus.emit('hit', { letter: 'Y', score: 2 });
    expect(say.mock.calls).toEqual([
      ['doble u', 'es'],
      ['why', 'en'],
    ]);
  });

  it('says it after a log installed first has heard the hit', () => {
    const bus = createEventBus();
    const log: string[] = [];
    bus.onAny((event) => log.push(event.name));
    const speech = createSpeech<VoiceInfo, FakeUtterance>({
      synth: null,
      utterance: (text, voice, volume) => ({ text, voice, volume }),
      bus,
      unlock: createAudioUnlock(() => new EventTarget()),
      isActivated: () => true,
      gestures: () => new EventTarget(),
      schedule: () => () => undefined,
    });
    speakCaughtLetters(bus, () => ({ language: 'es', voiceTiming: 'onCatch' }), speech);
    bus.emit('hit', { letter: 'A', score: 1 });
    expect(log).toEqual(['hit', 'speak']);
  });

  it('says nothing with the voice off, or for a miss or a wrong key', () => {
    const bus = createEventBus();
    const say = vi.fn(() => () => undefined);
    const settings = { language: 'es' as const, voiceTiming: 'off' as 'off' | 'onCatch' };
    const stop = speakCaughtLetters(bus, () => settings, { say });
    bus.emit('hit', { letter: 'A', score: 1 });
    settings.voiceTiming = 'onCatch';
    bus.emit('miss', { letter: 'A', lives: null, level: 1 });
    bus.emit('wrongKey', { key: 'B' });
    stop();
    bus.emit('hit', { letter: 'A', score: 2 });
    expect(say).not.toHaveBeenCalled();
  });
});

describe('speakCheers', () => {
  const phraseText = (phrase: string, language: string) => `${language}:${phrase}`;

  it('says the cheer’s phrase after the letter’s name, in the language chosen', () => {
    const bus = createEventBus();
    const calls: string[] = [];
    const say = vi.fn((text: string) => {
      calls.push(`say ${text}`);
      return () => undefined;
    });
    const sayNext = vi.fn((text: string) => {
      calls.push(`sayNext ${text}`);
      return () => undefined;
    });
    const settings = { language: 'es' as 'es' | 'en', voiceTiming: 'onCatch' as 'off' | 'onCatch' };
    speakCaughtLetters(bus, () => settings, { say });
    speakCheers(bus, () => settings, { sayNext }, phraseText);
    bus.emit('hit', { letter: 'A', score: 10 });
    bus.emit('cheer', { phrase: 'great', hits: 10 });
    settings.language = 'en';
    bus.emit('cheer', { phrase: 'star', hits: 20 });
    expect(calls).toEqual(['say a', 'sayNext es:great', 'sayNext en:star']);
  });

  it('says nothing with the voice off, or for other events, or once stopped', () => {
    const bus = createEventBus();
    const sayNext = vi.fn(() => () => undefined);
    const settings = { language: 'es' as const, voiceTiming: 'off' as 'off' | 'onCatch' };
    const stop = speakCheers(bus, () => settings, { sayNext }, phraseText);
    bus.emit('cheer', { phrase: 'great', hits: 10 });
    settings.voiceTiming = 'onCatch';
    bus.emit('hit', { letter: 'A', score: 11 });
    bus.emit('levelUp', { level: 2 });
    stop();
    bus.emit('cheer', { phrase: 'fast', hits: 20 });
    expect(sayNext).not.toHaveBeenCalled();
  });
});

describe('speakCalmDowns', () => {
  const slowDown = (language: string) => `${language}:slowDown`;

  it('says it in place of what is being said, in the language chosen', () => {
    const bus = createEventBus();
    const said: [string, string][] = [];
    const say = (text: string, language: string) => {
      said.push([text, language]);
      return () => undefined;
    };
    const settings = { language: 'es' as 'es' | 'en', voiceTiming: 'onCatch' as 'off' | 'onCatch' };
    speakCalmDowns(bus, () => settings, { say }, slowDown);
    bus.emit('calmDown');
    settings.language = 'en';
    bus.emit('calmDown');
    expect(said).toEqual([
      ['es:slowDown', 'es'],
      ['en:slowDown', 'en'],
    ]);
  });

  it('says nothing with the voice off, for the calm down’s end, or once stopped', () => {
    const bus = createEventBus();
    const say = vi.fn(() => () => undefined);
    const settings = { language: 'es' as const, voiceTiming: 'off' as 'off' | 'onCatch' };
    const stop = speakCalmDowns(bus, () => settings, { say }, slowDown);
    bus.emit('calmDown');
    settings.voiceTiming = 'onCatch';
    bus.emit('calmOver');
    stop();
    bus.emit('calmDown');
    expect(say).not.toHaveBeenCalled();
  });
});
