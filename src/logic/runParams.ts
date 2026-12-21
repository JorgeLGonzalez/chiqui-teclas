/**
 * Reads the run settings from the page's query string (SPEC: Built for AI
 * agents, Repeatable games; Debug hook): `?seed=` fixes the random generator,
 * `?speed=` speeds up the scene's clock, and `?debug=1` turns on the debug
 * hook. Two switches find out what stalls an iPad (SPEC: Debug, Audio
 * switches): `?session=auto` leaves the page's audio session alone, and
 * `?webaudio=0` makes the game with no sound effects at all. A value that
 * can't be used falls back to its default, with a warning saying why.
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
  /** `playback` (the default) asks for the playback audio session at load; `auto` leaves the browser's. */
  readonly session: 'playback' | 'auto';
  /** False with `?webaudio=0`: the game makes no audio context, so no sound effects. */
  readonly webAudio: boolean;
}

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

  let session: RunParams['session'] = 'playback';
  const sessionText = query.get('session');
  if (sessionText === 'auto' || sessionText === 'playback') {
    session = sessionText;
  } else if (sessionText !== null) {
    warnings.push(`?session=${sessionText} is not playback or auto; using playback`);
  }

  const webAudioText = query.get('webaudio');
  const webAudio = webAudioText !== '0' && webAudioText !== 'false';

  return { params: { seed, speed, debug, session, webAudio }, warnings };
}
