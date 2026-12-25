import { describe, expect, it } from 'vitest';
import { VOICE_CLIPS } from '../src/audio/voiceClips';
import { findTakes, loudness, padTakes, readingList, SECTIONS, sliceLevels } from './takes';

/** Levels for a recording: [ms, dB] stretches, with half a second of room noise at each end. */
function recording(...stretches: readonly (readonly [number, number])[]): number[] {
  return [[500, -60] as const, ...stretches, [500, -60] as const].flatMap(([ms, db]) => Array<number>(ms / 10).fill(db));
}
const WORD = [400, -18] as const;
const pause = (ms: number) => [ms, -60] as const;
const labels = (levels: number[], count: number, drop: number[] = []) =>
  findTakes(levels, count, { pauseMs: 400, drop }).map((take) => take.label);

describe('the reading list', () => {
  it('has every clip in exactly one section', () => {
    const read = (['es', 'en'] as const).flatMap((language) => SECTIONS.flatMap((section) => readingList(language, section)));
    expect(read).toHaveLength(VOICE_CLIPS.length);
    expect(new Set(read)).toEqual(new Set(VOICE_CLIPS));
  });

  it('puts the letters in order, with ñ after n', () => {
    expect(readingList('es', 'letters').map((clip) => clip.key.slice(7)).join(' ')).toBe(
      'a b c d e f g h i j k l m n enye o p q r s t u v w x y z',
    );
  });
});

describe('the levels', () => {
  it('are read from 2 up, with the one for higher levels last', () => {
    const keys = readingList('es', 'levels').map((clip) => clip.key);
    expect([keys[0], keys.at(-2), keys.at(-1)]).toEqual(['level-2', 'level-20', 'level-up']);
  });
});

describe('finding takes', () => {
  it('parts them at the pauses', () => {
    const takes = findTakes(recording(WORD, pause(600), WORD, pause(900), WORD), 3, { pauseMs: 400 });
    expect(takes).toEqual([
      { start: 50, end: 90, label: '1' },
      { start: 150, end: 190, label: '2' },
      { start: 280, end: 320, label: '3' },
    ]);
  });

  it('keeps a word with a short stop in it whole', () => {
    expect(labels(recording([200, -18], pause(80), [200, -18], pause(600), WORD), 2)).toEqual(['1', '2']);
  });

  it('parts two hurried takes at the longest short pause, only when some are missing', () => {
    const levels = recording(WORD, pause(140), WORD, pause(600), WORD, pause(110), WORD);
    expect(labels(levels, 3)).toEqual(['1a', '1b', '2']);
    expect(labels(levels, 2)).toEqual(['1', '2']);
  });

  it('keeps a recording of one phrase whole, whatever its pauses', () => {
    expect(findTakes(recording(WORD, pause(900), WORD), 1, { pauseMs: 400 })).toEqual([{ start: 50, end: 220, label: '1' }]);
  });

  it('ignores the taps that start and stop the recording, and faint rustles', () => {
    const tap = Array<number>(5).fill(-20);
    const levels = [...tap, ...recording(WORD, pause(600), [50, -48], pause(600), WORD), ...tap];
    expect(labels(levels, 2)).toEqual(['1', '2']);
  });

  it('returns extra takes for a person to drop, without renumbering the rest', () => {
    const levels = recording(WORD, pause(600), WORD, pause(600), WORD);
    expect(labels(levels, 2)).toEqual(['1', '2', '3']);
    expect(labels(levels, 2, [2])).toEqual(['1', '3']);
  });

  it('finds none in an empty or silent recording', () => {
    expect(labels([], 2)).toEqual([]);
    expect(labels(recording(), 2)).toEqual([]);
  });

  it('pads takes without reaching into the next one', () => {
    const takes = [{ start: 2, end: 20, label: '1' }, { start: 25, end: 40, label: '2' }];
    expect(padTakes(takes, 100)).toEqual([{ start: 0, end: 22, label: '1' }, { start: 23, end: 48, label: '2' }]);
  });
});

describe('levels', () => {
  it('measures each slice, and the loudness of speech without the silence around it', () => {
    const samples = new Int16Array(3000).fill(0).fill(3277, 1000, 2000);
    const levels = sliceLevels(samples, 100_000);
    expect(levels).toHaveLength(3);
    expect(levels[1]).toBeCloseTo(-20, 1);
    expect(loudness(levels)).toBeCloseTo(-20, 1);
  });
});
