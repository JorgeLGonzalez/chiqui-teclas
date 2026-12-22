/**
 * Reads the run settings from the page's query string (SPEC: Built for AI
 * agents, Repeatable games; Debug hook): `?seed=` fixes the random generator,
 * `?speed=` speeds up the scene's clock, and `?debug=1` turns on the debug
 * hook. `?playground=1` opens the playground in place of the game (SPEC:
 * Playground). Three switches find out what stalls an iPad (SPEC: Debug, Audio
 * switches): `?voice=tts` speaks with the browser's speech instead of the
 * recorded clips; `?session=auto` leaves the page's audio session alone; and
 * `?sfx=` picks how sound effects play: `webaudio` (always awake; the
 * default with clips), `idle` (Web Audio, asleep between effects; the
 * default with `?voice=tts`), `html5` (audio elements) or `off` (none;
 * `?webaudio=0` says the same). A value that can't be used falls back to
 * its default, with a warning saying why.
 *
 * Pure: it takes the query string, so it runs in Node.
 */
import { RUN } from '../config';

export interface RunParams {
  /** Seeds every game's random generator; a 32-bit unsigned integer. */
  readonly seed: number;
  /** Game seconds per real second. */
  readonly speed: number;
  /** True with `?debug=1`: `window.__chiqui` and the event log. */
  readonly debug: boolean;
  /** True with `?playground=1`: the menu that plays back any reward or sound, in place of the game. */
  readonly playground: boolean;
  /** `playback` (the default) asks for the playback audio session at load; `auto` leaves the browser's. */
  readonly session: 'playback' | 'auto';
  /** How sound effects play; `off` plays none. */
  readonly sfx: SfxMode;
  /** `clips` (the default) plays the recorded voice; `tts` uses the browser's speech. */
  readonly voice: 'clips' | 'tts';
}

export type SfxMode = 'webaudio' | 'idle' | 'html5' | 'off';
const SFX_MODES: readonly SfxMode[] = ['webaudio', 'idle', 'html5', 'off'];

export interface ParsedRunParams {
  readonly params: RunParams;
  /** One line for each value that was ignored or changed. */
  readonly warnings: readonly string[];
}

const LARGEST_SEED = 2 ** 32 - 1;

/** @param search the query string, with or without its leading `?` */
export function parseRunParams(search: string): ParsedRunParams {
  const query = new URLSearchParams(search);
  const warnings: string[] = [];

  let seed: number = RUN.defaultSeed;
  const seedText = query.get('seed');
  if (seedText !== null) {
    const value = Number(seedText);
    if (seedText.trim() !== '' && Number.isInteger(value) && value >= 0 && value <= LARGEST_SEED) {
      seed = value;
    } else {
      warnings.push(`?seed=${seedText} is not a whole number from 0 to ${LARGEST_SEED}; using ${RUN.defaultSeed}`);
    }
  }

  let speed: number = RUN.defaultSpeed;
  const speedText = query.get('speed');
  if (speedText !== null) {
    const value = Number(speedText);
    if (speedText.trim() === '' || !Number.isFinite(value) || value <= 0) {
      warnings.push(`?speed=${speedText} is not a positive number; using ${RUN.defaultSpeed}`);
    } else if (value < RUN.slowestSpeed || value > RUN.fastestSpeed) {
      speed = Math.min(Math.max(value, RUN.slowestSpeed), RUN.fastestSpeed);
      warnings.push(`?speed=${speedText} is outside ${RUN.slowestSpeed} to ${RUN.fastestSpeed}; using ${speed}`);
    } else {
      speed = value;
    }
  }

  const debugText = query.get('debug');
  const debug = debugText === '1' || debugText === 'true';

  const playgroundText = query.get('playground');
  const playground = playgroundText === '1' || playgroundText === 'true';

  let session: RunParams['session'] = 'playback';
  const sessionText = query.get('session');
  if (sessionText === 'auto' || sessionText === 'playback') {
    session = sessionText;
  } else if (sessionText !== null) {
    warnings.push(`?session=${sessionText} is not playback or auto; using playback`);
  }

  let voice: RunParams['voice'] = 'clips';
  const voiceText = query.get('voice');
  if (voiceText === 'clips' || voiceText === 'tts') {
    voice = voiceText;
  } else if (voiceText !== null) {
    warnings.push(`?voice=${voiceText} is not clips or tts; using clips`);
  }

  // With the browser's speech, Web Audio asleep between effects kept the
  // iPad from freezing; with the clips, the same audio plays both.
  const webAudioText = query.get('webaudio');
  const usualSfx: SfxMode = voice === 'tts' ? 'idle' : 'webaudio';
  let sfx: SfxMode = webAudioText === '0' || webAudioText === 'false' ? 'off' : usualSfx;
  const sfxText = query.get('sfx');
  const named = SFX_MODES.find((mode) => mode === sfxText);
  if (named !== undefined) {
    sfx = named;
  } else if (sfxText !== null) {
    warnings.push(`?sfx=${sfxText} is not ${SFX_MODES.join(', ')}; using ${sfx}`);
  }

  return { params: { seed, speed, debug, playground, session, sfx, voice }, warnings };
}
