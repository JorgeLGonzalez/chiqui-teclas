import { describe, expect, it } from 'vitest';
import { LEVEL_UP, REWARDS } from '../config';
import { SEGMENTS, segmentFills } from './ProgressBar';

describe('progress bar', () => {
  it('has a segment for each cheer on the way to a level-up: 5 of 10 hits', () => {
    expect(SEGMENTS).toBe(5);
    expect(SEGMENTS * REWARDS.hitsPerCheer).toBe(LEVEL_UP.hitsPerLevel);
  });

  it('starts empty, and each hit fills a tenth of the segment it is in', () => {
    expect(segmentFills(0)).toEqual([0, 0, 0, 0, 0]);
    expect(segmentFills(1)).toEqual([0.1, 0, 0, 0, 0]);
    expect(segmentFills(13)).toEqual([1, 0.3, 0, 0, 0]);
  });

  it('completes a segment on each 10th hit, and is full at the level-up', () => {
    expect(segmentFills(10)).toEqual([1, 0, 0, 0, 0]);
    expect(segmentFills(40)).toEqual([1, 1, 1, 1, 0]);
    expect(segmentFills(LEVEL_UP.hitsPerLevel)).toEqual([1, 1, 1, 1, 1]);
  });
});
