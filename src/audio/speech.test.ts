import { describe, expect, it, vi } from 'vitest';
import { SPEECH } from '../config';
import { createEventBus, type AnyBusEvent, type BusEvents } from '../game/bus';
import type { VoiceInfo } from '../logic/voices';
import {
  createSpeech,
  speakCalmDowns,
  speakCaughtLetters,
  speakCheers,
  speakingTimeoutMs,
  type SpeechDeps,
  type SpeechReport,
  type SynthLike,
  type UtteranceEvents,
} from './speech';
import { createAudioUnlock } from './unlock';

interface FakeUtterance {
  readonly text: string;
  readonly voice: VoiceInfo | null;
  readonly lang: string | null;
  readonly volume: number;
  readonly events: UtteranceEvents;
}

class FakeSynth implements SynthLike<VoiceInfo, FakeUtterance> {
  voices: VoiceInfo[] = [];
  spoken: FakeUtterance[] = [];
  cancels = 0;
  /** Every call, in order: `speak <text>` or `cancel`. */
  calls: string[] = [];
  readonly #listeners: (() => void)[] = [];

  getVoices() {
    return this.voices;
  }
  speak(utterance: FakeUtterance) {
    this.spoken.push(utterance);
    this.calls.push(`speak ${utterance.text}`);
  }
  cancel() {
    this.cancels += 1;
    this.calls.push('cancel');
  }
  addEventListener(_type: 'voiceschanged', listener: () => void) {
    this.#listeners.push(listener);
  }
  /** The browser's voices arrive. */
  load(voices: VoiceInfo[]) {
    this.voices = voices;
    for (const listener of this.#listeners) listener();
  }
  /** The texts handed over, without the silent unlocks. */
  get texts() {
    return this.spoken.filter((u) => u.volume > 0).map((u) => u.text);
  }
  /** The last thing handed over. */
  get last(): FakeUtterance {
    const last = this.spoken.at(-1);
    if (last === undefined) throw new Error('Nothing was spoken');
    return last;
  }
  /** The last thing handed over starts and then ends. */
  sayLast() {
    this.last.events.onStart();
    this.last.events.onEnd();
  }
}

/** Timers that run only when the test moves the clock. */
function fakeClock() {
  let now = 0;
  let timers: { run: () => void; at: number; ms: number }[] = [];
  const clock = {
    now: () => now,
    schedule(run: () => void, ms: number) {
      const timer = { run, at: now + ms, ms };
      timers.push(timer);
      return () => {
        timers = timers.filter((t) => t !== timer);
      };
    },
    /** Moves the clock `ms` ahead, running each timer due by then, in time order. */
    tick(ms = 0) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        timers = timers.filter((t) => t !== due);
        now = Math.max(now, due.at);
        due.run();
      }
      now = end;
    },
    pending: () => timers.map((t) => t.ms),
  };
  return clock;
}

const PAULINA: VoiceInfo = { name: 'Paulina', lang: 'es-MX', localService: true, default: false };
const SAMANTHA: VoiceInfo = { name: 'Samantha', lang: 'en-US', localService: true, default: true };

function setup({ voices = [PAULINA, SAMANTHA], activated = true, synth = new FakeSynth() as FakeSynth | null } = {}) {
  if (synth !== null) synth.voices = voices;
  const bus = createEventBus();
  const said: BusEvents['speak'][] = [];
  bus.on('speak', (event) => said.push(event));
  const events: AnyBusEvent[] = [];
  bus.onAny((event) => events.push(event));
  const gestures = new EventTarget();
  const clock = fakeClock();
  const state = { activated };
  const warn = vi.fn();
  const deps: SpeechDeps<VoiceInfo, FakeUtterance> = {
    synth,
    utterance: (text, voice, lang, volume, events) => ({ text, voice, lang, volume, events }),
    bus,
    unlock: createAudioUnlock(() => gestures),
    isActivated: () => state.activated,
    gestures: () => gestures,
    schedule: clock.schedule,
    now: clock.now,
    warn,
  };
  const speech = createSpeech(deps);
  const named = <K extends AnyBusEvent['name']>(name: K) =>
    events.filter((e): e is Extract<AnyBusEvent, { name: K }> => e.name === name).map((e) => e.payload);
  return { speech, synth, bus, said, named, gestures, clock, state, warn };
}

describe('createSpeech', () => {
  it('says text in the best voice for the language and logs it', () => {
    const { speech, synth, said, clock } = setup();
    speech.start();
    speech.say('be', 'es');
    clock.tick();
    synth?.sayLast();
    speech.say('bee', 'en');
    clock.tick();
    expect(synth?.spoken.map((u) => [u.text, u.voice?.name, u.volume])).toEqual([
      ['be', 'Paulina', SPEECH.volume],
      ['bee', 'Samantha', SPEECH.volume],
    ]);
    expect(said).toEqual([
      { text: 'be', language: 'es', voice: 'Paulina', voiceLang: 'es-MX' },
      { text: 'bee', language: 'en', voice: 'Samantha', voiceLang: 'en-US' },
    ]);
  });

  it('never calls the browser from inside say, only from a timer after it', () => {
    const { speech, synth, said, clock } = setup();
    speech.start();
    speech.say('a', 'es');
    expect(said).toHaveLength(1);
    expect(synth?.spoken).toEqual([]);
    clock.tick();
    expect(synth?.texts).toEqual(['a']);
  });

  it('says it in the chosen voice when the device has it, and logs that voice', () => {
    const monica: VoiceInfo = { name: 'Mónica', lang: 'es-ES', localService: true, default: false };
    const { speech, synth, said, clock } = setup({ voices: [PAULINA, monica, SAMANTHA] });
    const chosen: Record<'es' | 'en', string | null> = { es: 'Mónica', en: null };
    speech.start((language) => chosen[language]);
    for (const [text, language] of [
      ['bé', 'es'],
      ['bee', 'en'],
    ] as const) {
      speech.say(text, language);
      clock.tick();
      synth?.sayLast();
    }
    chosen.es = null;
    speech.say('ve', 'es');
    clock.tick();
    expect(synth?.spoken.map((u) => [u.text, u.voice?.name])).toEqual([
      ['bé', 'Mónica'],
      ['bee', 'Samantha'],
      ['ve', 'Paulina'],
    ]);
    expect(said[0]).toEqual({ text: 'bé', language: 'es', voice: 'Mónica', voiceLang: 'es-ES' });
  });

  it('finds the chosen voice by its id, telling apart voices with the same name', () => {
    const eddyMx: VoiceInfo = { name: 'Eddy', lang: 'es-MX', localService: true, default: true, voiceURI: 'eddy-mx' };
    const eddyEs: VoiceInfo = { name: 'Eddy', lang: 'es-ES', localService: true, default: true, voiceURI: 'eddy-es' };
    const { speech, synth, clock } = setup({ voices: [eddyMx, eddyEs] });
    speech.start(() => 'eddy-es');
    speech.say('a', 'es');
    clock.tick();
    expect(synth?.last.voice?.lang).toBe('es-ES');
  });

  it('uses the ranking’s pick when the chosen voice is missing on this device', () => {
    const { speech, synth, said, clock } = setup();
    speech.start(() => 'Google español');
    speech.say('bé', 'es');
    clock.tick();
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

  it('drops repeats from the list, and logs its size', () => {
    const compact: VoiceInfo = { ...PAULINA, voiceURI: 'com.apple.voice.compact.es-MX.Paulina' };
    const enhanced: VoiceInfo = { ...PAULINA, voiceURI: 'com.apple.voice.enhanced.es-MX.Paulina' };
    const { speech, synth, named } = setup({ voices: [] });
    speech.start();
    synth?.load([compact, enhanced, compact]);
    expect(speech.voices('es')).toEqual([enhanced]);
    const uri = (v: VoiceInfo) => `Paulina|es-MX|${v.voiceURI ?? ''}`;
    expect(named('voices')).toEqual([
      { listed: 0, count: 0, voices: [] },
      { listed: 3, count: 1, voices: [uri(compact), uri(enhanced), uri(compact)] },
    ]);
  });

  it('keeps the last list when the browser lists no voices for a moment', () => {
    const { speech, synth } = setup({ voices: [] });
    const changed = vi.fn();
    speech.subscribe(changed);
    speech.start();
    synth?.load([PAULINA]);
    synth?.load([]);
    expect(speech.status('es')).toBe('ready');
    expect(speech.voices('es')).toEqual([PAULINA]);
  });

  describe('one thing at a time', () => {
    it('hands over the next thing only once what is speaking ends, and never cancels for it', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.last.events.onStart();
      speech.say('be', 'es');
      clock.tick();
      expect(synth?.texts).toEqual(['a']);
      synth?.last.events.onEnd();
      clock.tick();
      expect(synth?.texts).toEqual(['a', 'be']);
      expect(synth?.cancels).toBe(0);
    });

    it('says only the latest of what waited its turn, so nothing piles up', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.last.events.onStart();
      speech.say('be', 'es');
      speech.say('ce', 'es');
      clock.tick();
      synth?.last.events.onEnd();
      clock.tick();
      expect(synth?.texts).toEqual(['a', 'ce']);
    });

    it('logs what became of each thing said', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.sayLast();
      expect(named('utterance')).toEqual([
        { text: 'a', outcome: 'start', error: null },
        { text: 'a', outcome: 'end', error: null },
      ]);
    });

    it('gives longer text longer to speak', () => {
      expect(speakingTimeoutMs('equis')).toBe(2500);
      expect(speakingTimeoutMs('Presiona Espacio para jugar')).toBe(4700);
    });

    it('reports an end, marked noEnd, if the browser never says it ended', () => {
      const { speech, synth, clock, named } = setup();
      const report = vi.fn();
      speech.start();
      speech.test('a', 'es', report);
      synth?.last.events.onStart();
      clock.tick(speakingTimeoutMs('a') - 1);
      expect(report).toHaveBeenLastCalledWith({ outcome: 'start', error: null, voice: 'Paulina' });
      clock.tick(1);
      expect(report).toHaveBeenLastCalledWith({ outcome: 'end', error: 'noEnd', voice: 'Paulina' });
      expect(named('utterance').at(-1)).toEqual({ text: 'a', outcome: 'end', error: 'noEnd' });
    });

    it('cuts short what never says it ended, then says the next after the cancel gap', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.last.events.onStart();
      speech.say('be', 'es');
      clock.tick(speakingTimeoutMs('a'));
      expect(synth?.cancels).toBe(1);
      expect(synth?.texts).toEqual(['a']);
      clock.tick(SPEECH.cancelGapMs);
      expect(synth?.texts).toEqual(['a', 'be']);
    });

    it('never gives up over things that spoke but never said they ended', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      for (let i = 0; i < SPEECH.giveUpAfter + 1; i += 1) {
        speech.say('a', 'es');
        clock.tick(SPEECH.cancelGapMs);
        synth?.last.events.onStart();
        clock.tick(speakingTimeoutMs('a'));
      }
      expect(named('speechGaveUp')).toEqual([]);
      expect(speech.status('es')).toBe('ready');
    });
  });

  describe('sayNext', () => {
    it('goes after what is waiting instead of replacing it', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      clock.tick();
      synth?.sayLast();
      clock.tick();
      expect(synth?.texts).toEqual(['a', '¡Muy bien!']);
      expect(synth?.cancels).toBe(0);
    });

    it('is dropped by the next say if its turn has not come', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      clock.tick();
      speech.say('be', 'es');
      synth?.sayLast();
      clock.tick();
      expect(synth?.texts).toEqual(['a', 'be']);
    });

    it('waits behind a request still waiting for voices, and both are said in order', () => {
      const { speech, synth, clock } = setup({ voices: [] });
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      synth?.load([PAULINA]);
      clock.tick();
      synth?.sayLast();
      clock.tick();
      expect(synth?.texts).toEqual(['a', '¡Muy bien!']);
    });

    it('is dropped from the wait by the next say', () => {
      const { speech, synth, clock } = setup({ voices: [] });
      speech.start();
      speech.say('a', 'es');
      speech.sayNext('¡Muy bien!', 'es');
      speech.say('be', 'es');
      synth?.load([PAULINA]);
      clock.tick();
      expect(synth?.texts).toEqual(['be']);
    });
  });

  it('waits for voiceschanged before speaking, then says the latest request', () => {
    const { speech, synth, said, clock } = setup({ voices: [] });
    speech.start();
    expect(speech.status('es')).toBe('loading');
    speech.say('a', 'es');
    speech.say('be', 'es');
    expect(said).toEqual([]);
    synth?.load([PAULINA]);
    expect(speech.status('es')).toBe('ready');
    clock.tick();
    expect(synth?.texts).toEqual(['be']);
  });

  it('decides a language has no voice once the list comes without one', () => {
    const { speech, synth, said, clock } = setup({ voices: [] });
    const changed = vi.fn();
    speech.subscribe(changed);
    speech.start();
    synth?.load([SAMANTHA]);
    expect(changed).toHaveBeenCalled();
    expect(speech.status('es')).toBe('none');
    expect(speech.status('en')).toBe('ready');
    speech.say('be', 'es');
    clock.tick();
    expect(said).toEqual([{ text: 'be', language: 'es', voice: null, voiceLang: null }]);
    expect(synth?.spoken).toEqual([]);
  });

  it('gives up waiting after the timeout and says nothing, but logs it', () => {
    const { speech, said, clock } = setup({ voices: [] });
    speech.start();
    speech.say('be', 'es');
    expect(clock.pending()).toEqual([SPEECH.voicesTimeoutMs]);
    clock.tick(SPEECH.voicesTimeoutMs);
    expect(speech.status('es')).toBe('none');
    expect(said).toEqual([{ text: 'be', language: 'es', voice: null, voiceLang: null }]);
  });

  it('still takes voices that come after the timeout', () => {
    const { speech, synth, clock } = setup({ voices: [] });
    speech.start();
    clock.tick(SPEECH.voicesTimeoutMs);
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

  describe('stopping', () => {
    it('cuts short what is speaking from a timer, and hands over nothing right after the cancel', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      const stop = speech.say('Presiona Espacio para jugar', 'es');
      clock.tick();
      synth?.last.events.onStart();
      stop();
      expect(synth?.cancels).toBe(0);
      speech.say('a', 'es');
      clock.tick();
      expect(synth?.calls).toEqual(['speak Presiona Espacio para jugar', 'cancel']);
      clock.tick(SPEECH.cancelGapMs);
      expect(synth?.calls).toEqual(['speak Presiona Espacio para jugar', 'cancel', 'speak a']);
    });

    it('drops it if its turn has not come, and leaves alone what was said before it', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      const stopOld = speech.say('one', 'es');
      clock.tick();
      synth?.sayLast();
      const stop = speech.say('two', 'es');
      stop();
      stopOld();
      clock.tick();
      expect(synth?.texts).toEqual(['one']);
      expect(synth?.cancels).toBe(0);
    });

    it('forgets a request still waiting for voices', () => {
      const { speech, synth, clock } = setup({ voices: [] });
      speech.start();
      speech.say('a', 'es')();
      synth?.load([PAULINA]);
      clock.tick();
      expect(synth?.spoken).toEqual([]);
    });

    it('does not count its own cancel as a failure', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      for (let i = 0; i < SPEECH.giveUpAfter; i += 1) {
        const stop = speech.say(`t${i}`, 'es');
        clock.tick(SPEECH.cancelGapMs);
        stop();
        clock.tick();
        synth?.last.events.onError('canceled');
        clock.tick(SPEECH.cancelGapMs);
      }
      expect(named('speechGaveUp')).toEqual([]);
      expect(speech.status('es')).toBe('ready');
    });
  });

  describe('a failing voice', () => {
    it('moves on when something never starts, cancelling it before the next', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      speech.say('be', 'es');
      clock.tick(SPEECH.startTimeoutMs);
      expect(named('utterance')).toEqual([{ text: 'a', outcome: 'error', error: 'noStart' }]);
      expect(synth?.calls).toEqual(['speak a', 'cancel']);
      clock.tick(SPEECH.cancelGapMs);
      expect(synth?.calls).toEqual(['speak a', 'cancel', 'speak be']);
    });

    it('counts an end without a start as a failure, as WebKit ends one it dropped', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.last.events.onEnd();
      expect(named('utterance')).toEqual([{ text: 'a', outcome: 'error', error: 'noStart' }]);
    });

    it('gives up for the page’s life after failures in a row, warns, and says it failed', () => {
      const { speech, synth, clock, named, warn } = setup();
      const changed = vi.fn();
      speech.start();
      speech.subscribe(changed);
      for (let i = 0; i < SPEECH.giveUpAfter; i += 1) {
        speech.say(`t${i}`, 'es');
        clock.tick();
        synth?.last.events.onError('synthesis-failed');
      }
      expect(named('speechGaveUp')).toEqual([{ failures: SPEECH.giveUpAfter }]);
      expect(warn).toHaveBeenCalledOnce();
      expect(speech.status('es')).toBe('failed');
      expect(changed).toHaveBeenCalled();
      const handed = synth?.spoken.length;
      speech.say('a', 'es');
      clock.tick(SPEECH.startTimeoutMs);
      expect(synth?.spoken.length).toBe(handed);
    });

    it('falls back from a failed voice to the next best, then to the language tag alone', () => {
      const monica: VoiceInfo = { name: 'Mónica', lang: 'es-ES', localService: true, default: false };
      const { speech, synth, clock, said } = setup({ voices: [PAULINA, monica, SAMANTHA] });
      speech.start(() => 'Mónica');
      const sayAndFail = (text: string) => {
        speech.say(text, 'es');
        clock.tick();
        const utterance = synth?.last;
        utterance?.events.onError('synthesis-failed');
        clock.tick();
        return utterance;
      };
      expect(sayAndFail('a')?.voice?.name).toBe('Mónica');
      expect(sayAndFail('be')?.voice?.name).toBe('Paulina');
      speech.say('ce', 'es');
      clock.tick();
      expect(synth?.last).toMatchObject({ text: 'ce', voice: null, lang: 'es-MX' });
      expect(said.at(-1)).toEqual({ text: 'ce', language: 'es', voice: null, voiceLang: 'es-MX' });
      synth?.sayLast();
      // The other language's voice is untouched.
      speech.say('bee', 'en');
      clock.tick();
      expect(synth?.last.voice?.name).toBe('Samantha');
    });

    it('keeps a voice that has spoken, after a miss', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.sayLast();
      speech.say('be', 'es');
      clock.tick();
      synth?.last.events.onEnd();
      clock.tick(SPEECH.cancelGapMs);
      speech.say('ce', 'es');
      clock.tick();
      expect(synth?.last).toMatchObject({ text: 'ce' });
      expect(synth?.last.voice?.name).toBe('Paulina');
    });

    it('does not count a voice cut short by its own cancel as failed', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      const stop = speech.say('a', 'es');
      clock.tick();
      stop();
      clock.tick();
      synth?.spoken[0]?.events.onError('canceled');
      clock.tick(SPEECH.cancelGapMs);
      speech.say('be', 'es');
      clock.tick();
      expect(synth?.last.voice?.name).toBe('Paulina');
    });

    it('starts counting again after something starts', () => {
      const { speech, synth, clock, named } = setup();
      speech.start();
      const fail = () => {
        speech.say('x', 'es');
        clock.tick();
        synth?.last.events.onError('synthesis-failed');
        clock.tick();
      };
      for (let i = 1; i < SPEECH.giveUpAfter; i += 1) fail();
      speech.say('ok', 'es');
      clock.tick();
      synth?.sayLast();
      clock.tick();
      for (let i = 1; i < SPEECH.giveUpAfter; i += 1) fail();
      expect(named('speechGaveUp')).toEqual([]);
    });
  });

  describe('test', () => {
    it('reports what became of it', () => {
      const { speech, synth, clock } = setup();
      const reports: SpeechReport[] = [];
      speech.start();
      speech.test('a, be', 'es', (report) => reports.push(report));
      clock.tick();
      synth?.sayLast();
      expect(reports).toEqual([
        { outcome: 'start', error: null, voice: 'Paulina' },
        { outcome: 'end', error: null, voice: 'Paulina' },
      ]);
      speech.test('a, be', 'es', (report) => reports.push(report));
      clock.tick(SPEECH.startTimeoutMs);
      expect(reports.at(-1)).toEqual({ outcome: 'error', error: 'noStart', voice: 'Paulina' });
    });

    it('reports a missing voice, or no speech at all', () => {
      const reports: SpeechReport[] = [];
      const noVoice = setup({ voices: [SAMANTHA] });
      noVoice.speech.start();
      noVoice.speech.test('a', 'es', (report) => reports.push(report));
      const noSpeech = setup({ synth: null });
      noSpeech.speech.start();
      noSpeech.speech.test('a', 'es', (report) => reports.push(report));
      expect(reports).toEqual([
        { outcome: 'error', error: 'noVoice', voice: null },
        { outcome: 'error', error: 'noSpeech', voice: null },
      ]);
    });

    it('speaks at once, inside the call, when nothing else is speaking', () => {
      const { speech, synth } = setup();
      speech.start();
      speech.test('a, be', 'es', () => undefined);
      expect(synth?.texts).toEqual(['a, be']);
    });

    it('waits its turn when something is speaking, without cancelling it', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      synth?.last.events.onStart();
      speech.test('a, be', 'es', () => undefined);
      expect(synth?.texts).toEqual(['a']);
      synth?.last.events.onEnd();
      clock.tick();
      expect(synth?.texts).toEqual(['a', 'a, be']);
      expect(synth?.cancels).toBe(0);
    });

    it('reports a test replaced before its turn as dropped', () => {
      const { speech, synth, clock } = setup();
      const report = vi.fn();
      speech.start();
      speech.say('a', 'es');
      clock.tick();
      speech.test('a, be', 'es', report);
      speech.say('ce', 'es');
      expect(report).toHaveBeenCalledWith({ outcome: 'error', error: 'dropped', voice: null });
      expect(synth?.texts).toEqual(['a']);
    });

    it('tries again after the voice gave up', () => {
      const { speech, synth, clock } = setup();
      speech.start();
      for (let i = 0; i < SPEECH.giveUpAfter; i += 1) {
        speech.say(`t${i}`, 'es');
        clock.tick();
        synth?.last.events.onError('synthesis-failed');
      }
      expect(speech.status('es')).toBe('failed');
      const report = vi.fn();
      speech.test('a', 'es', report);
      expect(speech.status('es')).toBe('ready');
      clock.tick();
      synth?.sayLast();
      expect(report).toHaveBeenLastCalledWith({ outcome: 'end', error: null, voice: null });
    });
  });

  describe('unlock', () => {
    it('says a space, silently, inside the gesture', () => {
      const { speech, synth, gestures } = setup({ activated: false });
      speech.start();
      gestures.dispatchEvent(new Event('keydown'));
      expect(synth?.spoken.map(({ text, voice, lang, volume }) => ({ text, voice, lang, volume }))).toEqual([
        { text: ' ', voice: null, lang: null, volume: 0 },
      ]);
    });

    it('counts the events of one tap as one try', () => {
      const { speech, synth, gestures } = setup({ activated: false });
      speech.start();
      for (const name of ['pointerup', 'touchend', 'click']) gestures.dispatchEvent(new Event(name));
      expect(synth?.spoken).toHaveLength(1);
    });

    it('tries on each gesture until some speech has started', () => {
      const { speech, synth, gestures, clock } = setup({ activated: false });
      speech.start();
      gestures.dispatchEvent(new Event('keydown'));
      clock.tick(1000);
      gestures.dispatchEvent(new Event('click'));
      synth?.last.events.onStart();
      clock.tick(1000);
      gestures.dispatchEvent(new Event('click'));
      expect(synth?.spoken).toHaveLength(2);
    });

    it('stops after a few gestures if nothing ever starts', () => {
      const { speech, synth, gestures, clock } = setup({ activated: false });
      speech.start();
      for (let i = 0; i < SPEECH.unlockGestures + 2; i += 1) {
        gestures.dispatchEvent(new Event('keydown'));
        clock.tick(1000);
      }
      expect(synth?.spoken).toHaveLength(SPEECH.unlockGestures);
    });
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
      const { speech, said, gestures, clock } = setup({ activated: false });
      speech.start();
      speech.sayWhenAllowed('Press Space to play', 'en');
      gestures.dispatchEvent(new Event('mousedown'));
      clock.tick();
      expect(said).toEqual([]);
      gestures.dispatchEvent(new Event('keydown'));
      expect(said).toEqual([]);
      clock.tick();
      expect(said.map((s) => s.text)).toEqual(['Press Space to play']);
      gestures.dispatchEvent(new Event('click'));
      clock.tick();
      expect(said).toHaveLength(1);
    });

    it('says nothing if stopped before the gesture or just after it', () => {
      const { speech, said, gestures, clock } = setup({ activated: false });
      speech.start();
      speech.sayWhenAllowed('Press Space to play', 'en')();
      gestures.dispatchEvent(new Event('keydown'));
      clock.tick();
      const stop = speech.sayWhenAllowed('Press Space to play', 'en');
      gestures.dispatchEvent(new Event('keydown'));
      stop();
      clock.tick();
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
    bus.emit('hit', { letter: 'W', score: 1, towardLevel: 0 });
    settings.language = 'en';
    bus.emit('hit', { letter: 'Y', score: 2, towardLevel: 0 });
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
      utterance: (text, voice, lang, volume, events) => ({ text, voice, lang, volume, events }),
      bus,
      unlock: createAudioUnlock(() => new EventTarget()),
      isActivated: () => true,
      gestures: () => new EventTarget(),
      schedule: () => () => undefined,
      now: () => 0,
      warn: () => undefined,
    });
    speakCaughtLetters(bus, () => ({ language: 'es', voiceTiming: 'onCatch' }), speech);
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    expect(log).toEqual(['hit', 'speak']);
  });

  it('says nothing with the voice off, or for a miss or a wrong key', () => {
    const bus = createEventBus();
    const say = vi.fn(() => () => undefined);
    const settings = { language: 'es' as const, voiceTiming: 'off' as 'off' | 'onCatch' };
    const stop = speakCaughtLetters(bus, () => settings, { say });
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    settings.voiceTiming = 'onCatch';
    bus.emit('miss', { letter: 'A', lives: null, level: 1 });
    bus.emit('wrongKey', { key: 'B' });
    stop();
    bus.emit('hit', { letter: 'A', score: 2, towardLevel: 0 });
    expect(say).not.toHaveBeenCalled();
  });
});

describe('speakCheers', () => {
  const phraseText = (phrase: string, language: string) => `${language}:${phrase}`;
  const levelText = (level: number, language: string) => `${language}:level ${level}`;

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
    speakCheers(bus, () => settings, { sayNext }, phraseText, levelText);
    bus.emit('hit', { letter: 'A', score: 10, towardLevel: 0 });
    bus.emit('cheer', { phrase: 'great', hits: 10 });
    settings.language = 'en';
    bus.emit('cheer', { phrase: 'star', hits: 20 });
    expect(calls).toEqual(['say a', 'sayNext es:great', 'sayNext en:star']);
  });

  it('says the level at a level-up, in place of its hit’s cheer, and the next cheer as usual', () => {
    const bus = createEventBus();
    const said: string[] = [];
    const sayNext = vi.fn((text: string) => {
      said.push(text);
      return () => undefined;
    });
    const settings = { language: 'es' as const, voiceTiming: 'onCatch' as 'off' | 'onCatch' };
    speakCheers(bus, () => settings, { sayNext }, phraseText, levelText);
    bus.emit('hit', { letter: 'A', score: 50, towardLevel: 0 });
    bus.emit('levelUp', { mode: 'relaxed', level: 2 });
    bus.emit('cheer', { phrase: 'great', hits: 50 });
    bus.emit('hit', { letter: 'B', score: 60, towardLevel: 0 });
    bus.emit('cheer', { phrase: 'star', hits: 60 });
    expect(said).toEqual(['es:level 2', 'es:star']);
  });

  it('says nothing with the voice off, or for other events, or once stopped', () => {
    const bus = createEventBus();
    const sayNext = vi.fn(() => () => undefined);
    const settings = { language: 'es' as const, voiceTiming: 'off' as 'off' | 'onCatch' };
    const stop = speakCheers(bus, () => settings, { sayNext }, phraseText, levelText);
    bus.emit('cheer', { phrase: 'great', hits: 10 });
    bus.emit('levelUp', { mode: 'relaxed', level: 2 });
    settings.voiceTiming = 'onCatch';
    bus.emit('hit', { letter: 'A', score: 11, towardLevel: 0 });
    bus.emit('wrongKey', { key: 'B' });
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
