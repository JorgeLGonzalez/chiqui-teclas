import { describe, expect, it } from 'vitest';
import { LEVEL_UP } from '../config';
import { pointsForHit, pointsText, scoreHit, scoreMiss, startProgress, type Progress } from './scoring';

function hits(progress: Progress, count: number): Progress {
  let current = progress;
  for (let i = 0; i < count; i++) {
    current = scoreHit(current).progress;
  }
  return current;
}

function misses(progress: Progress, count: number): Progress {
  let current = progress;
  for (let i = 0; i < count; i++) {
    current = scoreMiss(current).progress;
  }
  return current;
}

describe('startProgress', () => {
  it('starts at level 1 with no score and the mode’s lives', () => {
    expect(startProgress('challenge')).toMatchObject({ score: 0, level: 1, lives: 5, missStreak: 0, over: false });
    expect(startProgress('relaxed')).toMatchObject({ score: 0, level: 1, lives: null, missStreak: 0, over: false });
  });

  it('can start at a higher level, with the hits toward the next one at 0', () => {
    expect(startProgress('challenge', 4)).toMatchObject({ score: 0, level: 4, lives: 5, hitsTowardLevel: 0 });
    expect(hits(startProgress('relaxed', 3), LEVEL_UP.hitsPerLevel).level).toBe(4);
  });

  it('refuses a level that isn’t a whole number of 1 or more', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => startProgress('relaxed', bad)).toThrow(RangeError);
    }
  });
});

describe('scoreHit', () => {
  it('adds 1 point per hit', () => {
    expect(scoreHit(startProgress('challenge')).progress.score).toBe(1);
    expect(hits(startProgress('relaxed'), 7).score).toBe(7);
  });

  it('levels up on every 10th hit', () => {
    const nine = hits(startProgress('challenge'), LEVEL_UP.hitsPerLevel - 1);
    expect(nine.level).toBe(1);

    const tenth = scoreHit(nine);
    expect(tenth.leveledUp).toBe(true);
    expect(tenth.progress.level).toBe(2);

    expect(scoreHit(tenth.progress).leveledUp).toBe(false);
    expect(hits(startProgress('challenge'), 3 * LEVEL_UP.hitsPerLevel).level).toBe(4);
  });

  it('keeps leveling up in challenge mode with no level limit', () => {
    expect(hits(startProgress('challenge'), 50 * LEVEL_UP.hitsPerLevel).level).toBe(51);
  });

  it('keeps leveling up in relaxed mode too, past the end of its level table', () => {
    const progress = hits(startProgress('relaxed'), 10 * LEVEL_UP.hitsPerLevel);
    expect(progress.level).toBe(11);
    // Each level's 50 hits score that level: 50 × (1 + 2 + … + 10).
    expect(progress.score).toBe(LEVEL_UP.hitsPerLevel * 55);
  });

  it('scores each hit at its level: +1 at level 1, +2 at level 2', () => {
    expect([1, 2, 7].map(pointsForHit)).toEqual([1, 2, 7]);
    const first = scoreHit(startProgress('relaxed'));
    expect(first).toMatchObject({ points: 1, progress: { score: 1 } });
    const two = scoreHit(startProgress('challenge', 2));
    expect(two).toMatchObject({ points: 2, progress: { score: 2 } });
    expect(pointsText(1)).toBe('+1');
    expect(pointsText(12)).toBe('+12');
  });

  it('scores the level-up hit at the level it leaves', () => {
    const almost = hits(startProgress('relaxed'), LEVEL_UP.hitsPerLevel - 1);
    const up = scoreHit(almost);
    expect(up).toMatchObject({ leveledUp: true, points: 1, progress: { level: 2, score: LEVEL_UP.hitsPerLevel } });
    expect(scoreHit(up.progress).points).toBe(2);
  });

  it('resets the miss streak', () => {
    const missed = misses(startProgress('challenge'), 2);
    expect(missed.missStreak).toBe(2);
    expect(scoreHit(missed).progress.missStreak).toBe(0);
  });

  it('does nothing once the game is over', () => {
    const over = misses(startProgress('challenge'), 5);
    expect(scoreHit(over)).toEqual({ progress: over, leveledUp: false, points: 0 });
  });
});

describe('scoreMiss in challenge mode', () => {
  it('loses a life per miss', () => {
    const result = scoreMiss(startProgress('challenge'));
    expect(result.progress.lives).toBe(4);
    expect(result.gameOver).toBe(false);
  });

  it('ends the game when the last life is lost', () => {
    const four = misses(startProgress('challenge'), 4);
    expect(four.lives).toBe(1);
    expect(four.over).toBe(false);

    const fifth = scoreMiss(four);
    expect(fifth.gameOver).toBe(true);
    expect(fifth.progress).toMatchObject({ lives: 0, over: true });
  });

  it('does nothing once the game is over', () => {
    const over = misses(startProgress('challenge'), 5);
    expect(scoreMiss(over)).toEqual({ progress: over, leveledDown: false, gameOver: false });
  });

  it('never drops a level', () => {
    const levelThree = hits(startProgress('challenge'), 2 * LEVEL_UP.hitsPerLevel);
    const result = misses(levelThree, 4);
    expect(result.level).toBe(3);
  });

  it('keeps the score', () => {
    expect(misses(hits(startProgress('challenge'), 6), 2).score).toBe(6);
  });
});

describe('scoreMiss in relaxed mode', () => {
  const levelThree = hits(startProgress('relaxed'), 2 * LEVEL_UP.hitsPerLevel);

  it('never loses lives and never ends', () => {
    const progress = misses(startProgress('relaxed'), 100);
    expect(progress.lives).toBeNull();
    expect(progress.over).toBe(false);
  });

  it('drops a level after 3 misses in a row', () => {
    expect(levelThree.level).toBe(3);
    const two = misses(levelThree, 2);
    expect(two.level).toBe(3);

    const third = scoreMiss(two);
    expect(third.leveledDown).toBe(true);
    expect(third.progress.level).toBe(2);
    expect(third.progress.missStreak).toBe(0);
  });

  it('drops another level after 3 more misses in a row', () => {
    expect(misses(levelThree, 6).level).toBe(1);
  });

  it('never drops below level 1', () => {
    const result = misses(startProgress('relaxed'), 3);
    expect(result.level).toBe(1);
    expect(misses(startProgress('relaxed'), 30).level).toBe(1);
  });

  it('does not drop a level when a hit breaks the streak', () => {
    const progress = misses(scoreHit(misses(levelThree, 2)).progress, 2);
    expect(progress.level).toBe(3);
    expect(progress.missStreak).toBe(2);
  });

  it('counts hits toward the next level from 0 after dropping a level', () => {
    const almost = hits(startProgress('relaxed'), LEVEL_UP.hitsPerLevel + 5);
    expect(almost).toMatchObject({ level: 2, hitsTowardLevel: 5 });

    const dropped = misses(almost, 3);
    expect(dropped).toMatchObject({ level: 1, hitsTowardLevel: 0 });
    expect(hits(dropped, LEVEL_UP.hitsPerLevel - 1).level).toBe(1);
    expect(hits(dropped, LEVEL_UP.hitsPerLevel).level).toBe(2);
  });

  it('climbs back up after dropping from the highest level', () => {
    const dropped = misses(levelThree, 3);
    expect(hits(dropped, LEVEL_UP.hitsPerLevel).level).toBe(3);
  });
});
