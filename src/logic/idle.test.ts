import { describe, expect, it } from 'vitest';
import { CLOCK, IDLE } from '../config';
import { letterMissed, nobodyPlaying, seen } from './idle';

describe('nobody playing', () => {
  it('uses the spec’s numbers', () => {
    expect(IDLE).toEqual({ seconds: 20, missesInARow: 3, missesInARowToSaveGame: 2 });
  });

  it('starts with someone there', () => {
    expect(nobodyPlaying(seen(0), 0)).toBe(false);
  });

  it('is nobody after 20 seconds with no key or tap, and not a moment before', () => {
    expect(nobodyPlaying(seen(5), 24.9)).toBe(false);
    expect(nobodyPlaying(seen(5), 25)).toBe(true);
  });

  it('counts 20 seconds of 60 Hz steps as 20 seconds, though the sum drifts a hair under', () => {
    let now = 0;
    for (let i = 0; i < 20 / CLOCK.stepSeconds; i += 1) now += CLOCK.stepSeconds;
    expect(nobodyPlaying(seen(0), now)).toBe(true);
  });

  it('is nobody on the 3rd miss in a row, however soon', () => {
    const one = letterMissed(seen(0));
    const two = letterMissed(one);
    expect(nobodyPlaying(two, 1)).toBe(false);
    expect(nobodyPlaying(letterMissed(two), 1)).toBe(true);
  });

  it('starts over on a key or tap: the misses and the time', () => {
    const missed = letterMissed(letterMissed(seen(0)));
    const again = seen(19);
    expect(again).toEqual({ seenAt: 19, missesInARow: 0 });
    expect(nobodyPlaying(letterMissed(letterMissed(again)), 38)).toBe(false);
    expect(nobodyPlaying(letterMissed(missed), 1)).toBe(true);
  });

  it('runs on the clock it is given, so a pause that stops the clock holds it', () => {
    // 15 game seconds, then a pause of any length that doesn't move the clock, then 5 more.
    const idle = seen(0);
    expect(nobodyPlaying(idle, 15)).toBe(false);
    expect(nobodyPlaying(idle, 15 + 4.9)).toBe(false);
    expect(nobodyPlaying(idle, 15 + 5)).toBe(true);
  });
});
