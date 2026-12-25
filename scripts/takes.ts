/**
 * Finds the takes in one long recording of someone reading a list aloud, for
 * `scripts/import-voice.ts`. Works on sound levels, not samples, and knows
 * nothing about files or ffmpeg.
 */
import { VOICE_CLIPS, type VoiceClip } from '../src/audio/voiceClips.ts';
import type { Language } from '../src/logic/letterNames.ts';

/** Length of the slice each level measures, in ms. */
export const SLICE_MS = 10;

/** The parts of the reading list, each its own recording so a slip in one can't shift the rest. */
export const SECTIONS = ['letters', 'prompts', 'cheers', 'levels', 'stickers', 'sample'] as const;
export type Section = (typeof SECTIONS)[number];

const SECTION_PREFIXES: readonly (readonly [string, Section])[] = [
  ['letter-', 'letters'],
  ['cheer-', 'cheers'],
  // "¡Subiste de nivel!" (level-up) is read after the numbered levels.
  ['level-', 'levels'],
  ['sticker-', 'stickers'],
  // Probar's "a, bé, ce, cu, ve", whose pauses would look like takes.
  ['sample', 'sample'],
];

export function sectionOf(clip: Pick<VoiceClip, 'key'>): Section {
  return SECTION_PREFIXES.find(([prefix]) => clip.key.startsWith(prefix))?.[1] ?? 'prompts';
}

/** The clips to read for a section, in reading order. */
export function readingList(language: Language, section: Section): VoiceClip[] {
  const clips = VOICE_CLIPS.filter((clip) => clip.language === language && sectionOf(clip) === section);
  const isLast = (clip: VoiceClip) => clip.key === 'level-up';
  return [...clips.filter((clip) => !isLast(clip)), ...clips.filter(isLast)];
}

/** A stretch of the recording, in slices; `end` is just past the last one. */
export interface Take {
  readonly start: number;
  readonly end: number;
  /** Its number in the recording, for `--drop`: "3", or "3a" and "3b" when it was split at a short pause. */
  readonly label: string;
}

/** How far above the room's noise counts as sound, in dB. */
const ABOVE_NOISE = 11;
/** Sound that never gets within this of the loudest slice, in dB, is a rustle or a click and not a take. */
const QUIET = 28;
/** Silences shorter than this, in ms, are inside a word, such as the stop in "jota". */
const MIN_GAP_MS = 100;
/** Sound this near the ends of the file, in ms, is the tap that starts or stops the recording. */
const EDGE_MS = 150;

/** An RMS level in dB for each whole slice of `samples` (16-bit). */
export function sliceLevels(samples: Int16Array, rate: number): number[] {
  const size = Math.round((rate * SLICE_MS) / 1000);
  return Array.from({ length: Math.floor(samples.length / size) }, (_, i) => {
    let sum = 0;
    for (let at = i * size; at < (i + 1) * size; at++) sum += samples[at] ** 2;
    return 20 * Math.log10(Math.max(1, Math.sqrt(sum / size)) / 32768);
  });
}

/** How loud speech is, in dB: the mean power of its loud slices, so silence around it doesn't count. */
export function loudness(levels: readonly number[]): number {
  const top = levels.reduce((a, b) => Math.max(a, b), -Infinity);
  const powers = levels.filter((level) => level > top - 20).map((level) => 10 ** (level / 10));
  return 10 * Math.log10(powers.reduce((a, b) => a + b, 0) / powers.length);
}

interface Run {
  start: number;
  end: number;
}

/** The stretches of sound, with the silences inside words closed up and stray noises left out. */
function findRuns(levels: readonly number[]): Run[] {
  if (levels.length === 0) return [];
  const noise = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 5)];
  const top = levels.reduce((a, b) => Math.max(a, b), -Infinity);
  const runs: Run[] = [];
  levels.forEach((level, i) => {
    if (level <= noise + ABOVE_NOISE) return;
    const last = runs.at(-1);
    if (last && (i - last.end) * SLICE_MS < MIN_GAP_MS) last.end = i + 1;
    else runs.push({ start: i, end: i + 1 });
  });
  const edge = EDGE_MS / SLICE_MS;
  return runs.filter(
    ({ start, end }) =>
      start >= edge && end <= levels.length - edge && levels.slice(start, end).some((level) => level > top - QUIET),
  );
}

/**
 * The takes in a recording that should hold `count`. A silence of `pauseMs`
 * always parts two takes. If that finds too few, the reader hurried, so the
 * longest of the shorter silences part them too. Too many are returned as they
 * are: only a person can tell a retake from a phrase. A recording of one
 * phrase is one take, whatever its pauses.
 */
export function findTakes(
  levels: readonly number[],
  count: number,
  { pauseMs, drop = [] }: { readonly pauseMs: number; readonly drop?: readonly number[] },
): Take[] {
  const groups: Run[][] = [];
  for (const run of findRuns(levels)) {
    const previous = groups.at(-1)?.at(-1);
    if (previous && (count === 1 || (run.start - previous.end) * SLICE_MS < pauseMs)) groups.at(-1)?.push(run);
    else groups.push([run]);
  }
  const kept = groups.map((runs, i) => ({ runs, number: i + 1 })).filter(({ number }) => !drop.includes(number));

  const shortGaps = kept
    .flatMap(({ runs }) => runs.slice(1).map((run, i) => ({ at: run, length: run.start - runs[i].end })))
    .sort((a, b) => b.length - a.length);
  const cuts = new Set(shortGaps.slice(0, Math.max(0, count - kept.length)).map(({ at }) => at));

  return kept.flatMap(({ runs, number }) => {
    const parts: Run[] = [];
    for (const run of runs) {
      const part = parts.at(-1);
      if (part && !cuts.has(run)) part.end = run.end;
      else parts.push({ ...run });
    }
    return parts.map((part, i) => ({
      ...part,
      label: parts.length === 1 ? String(number) : `${number}${String.fromCharCode(97 + i)}`,
    }));
  });
}

/** A little room around each take so soft starts and ends aren't clipped, never past halfway to its neighbor. */
export function padTakes(takes: readonly Take[], length: number): Take[] {
  return takes.map((take, i) => {
    const before = i === 0 ? 0 : Math.ceil((takes[i - 1].end + take.start) / 2);
    const after = i === takes.length - 1 ? length : Math.floor((take.end + takes[i + 1].start) / 2);
    return { ...take, start: Math.max(before, take.start - 4), end: Math.min(after, take.end + 8) };
  });
}
