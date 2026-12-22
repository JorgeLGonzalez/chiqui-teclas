import { describe, expect, it } from 'vitest';
import { LEVEL_UP, REWARDS } from '../config';
import { createRandom, type Random } from './random';
import {
  CHEER_PHRASES,
  FANCY_EFFECTS,
  isCheerHit,
  nextEffect,
  nextPhrase,
  rewardAfterHit,
  rewardsRandom,
  rewardsSeed,
  startRewards,
  type CheerPhrase,
  type FancyEffect,
  type Rewards,
} from './rewards';

interface Played {
  /** Each hit's cheer, or null. */
  readonly cheers: (CheerPhrase | null)[];
  /** Each hit's fancy effect, or null. */
  readonly fancies: (FancyEffect | null)[];
  /** The rewards after the last hit. */
  readonly rewards: Rewards;
}

/** Plays `count` hits from the start. */
function play(count: number, seed = 7, random: Random = rewardsRandom(seed)): Played {
  let rewards = startRewards();
  const cheers: (CheerPhrase | null)[] = [];
  const fancies: (FancyEffect | null)[] = [];
  for (let i = 0; i < count; i += 1) {
    // From level 1 with no drop, the hits toward the level are the game's hits, 50 to a level.
    const hits = i + 1;
    const result = rewardAfterHit(rewards, random, isCheerHit(hits % LEVEL_UP.hitsPerLevel, hits % LEVEL_UP.hitsPerLevel === 0));
    rewards = result.rewards;
    cheers.push(result.cheer);
    fancies.push(result.fancy);
  }
  return { cheers, fancies, rewards };
}

/** A stream that counts its draws. */
function counting(seed: number): { random: Random; draws: () => number } {
  const inner = rewardsRandom(seed);
  let draws = 0;
  const random: Random = {
    next: () => {
      draws += 1;
      return inner.next();
    },
    int: (min, max) => min + Math.floor(random.next() * (max - min + 1)),
    float: (min, max) => min + random.next() * (max - min),
    pick: (items) => {
      const item = items[random.int(0, items.length - 1)];
      if (item === undefined) throw new RangeError('empty');
      return item;
    },
  };
  return { random, draws: () => draws };
}

describe('rewards', () => {
  it('starts with no hits and no phrase', () => {
    expect(startRewards()).toEqual({ hits: 0, lastPhrase: null, lastEffect: null, lastShow: null, lastWasFancy: false });
  });

  it('cheers on hits 10, 20, 30… and on no other', () => {
    expect(REWARDS.hitsPerCheer).toBe(10);
    const { cheers, rewards } = play(45);
    const cheerHits = cheers.flatMap((cheer, i) => (cheer === null ? [] : [i + 1]));
    expect(cheerHits).toEqual([10, 20, 30, 40]);
    expect(rewards.hits).toBe(45);
  });

  it('cheers when the hits toward the next level reach 10, 20, 30 or 40, and on the level-up', () => {
    expect([0, 1, 9, 11, 19, 49].map((n) => isCheerHit(n, false))).toEqual([false, false, false, false, false, false]);
    expect([10, 20, 30, 40].map((n) => isCheerHit(n, false))).toEqual([true, true, true, true]);
    // The level-up hit brings the count back to 0; it's still a cheer.
    expect(isCheerHit(0, true)).toBe(true);
  });

  it('never repeats the last phrase, and uses every phrase over time', () => {
    const phrases = play(2000).cheers.filter((cheer) => cheer !== null);
    expect(phrases).toHaveLength(200);
    for (let i = 1; i < phrases.length; i += 1) {
      expect(phrases[i]).not.toBe(phrases[i - 1]);
    }
    expect(new Set(phrases)).toEqual(new Set(CHEER_PHRASES));
  });

  it('keeps the last phrase in its state', () => {
    const { cheers, rewards } = play(20);
    expect(rewards.lastPhrase).toBe(cheers[19]);
  });

  it('picks the next phrase from all but the last', () => {
    const random = createRandom(3);
    for (const last of CHEER_PHRASES) {
      for (let i = 0; i < 50; i += 1) {
        const phrase = nextPhrase(random, last);
        expect(phrase).not.toBe(last);
        expect(CHEER_PHRASES).toContain(phrase);
      }
    }
  });

  it('draws on a cheer and on a hit that may be fancy, never on the hit after a fancy one', () => {
    const { random, draws } = counting(11);
    let rewards = startRewards();
    for (let i = 0; i < 300; i += 1) {
      const before = draws();
      const result = rewardAfterHit(rewards, random, (i + 1) % REWARDS.hitsPerCheer === 0);
      const drew = draws() - before;
      if (rewards.lastWasFancy && result.cheer === null) {
        expect(drew).toBe(0);
      } else if (result.cheer !== null) {
        expect(drew).toBe(1);
      } else {
        // Whether it's fancy, and then which effect.
        expect(drew).toBe(result.fancy === null ? 1 : 2);
      }
      rewards = result.rewards;
    }
  });

  describe('fancy hits', () => {
    it('come about 1 hit in 8 over a long game', () => {
      expect(REWARDS.fancy.chance).toBeGreaterThan(1 / 8);
      for (const seed of [1, 2, 3]) {
        const { fancies } = play(20_000, seed);
        const share = fancies.filter((fancy) => fancy !== null).length / fancies.length;
        expect(share).toBeGreaterThan(1 / 8 - 0.01);
        expect(share).toBeLessThan(1 / 8 + 0.01);
      }
    });

    it('never come twice in a row, nor on a cheer’s hit', () => {
      const { cheers, fancies } = play(5000);
      fancies.forEach((fancy, i) => {
        if (cheers[i] !== null) expect(fancy).toBeNull();
        if (i > 0 && fancies[i - 1] !== null) expect(fancy).toBeNull();
      });
    });

    it('never repeat the last effect, and use every effect over time', () => {
      const effects = play(2000).fancies.filter((fancy) => fancy !== null);
      expect(effects.length).toBeGreaterThan(100);
      for (let i = 1; i < effects.length; i += 1) {
        expect(effects[i]).not.toBe(effects[i - 1]);
      }
      expect(new Set(effects)).toEqual(new Set(FANCY_EFFECTS));
    });

    it('keep the last effect, and whether the last hit was fancy, in the state', () => {
      const { fancies, rewards } = play(200);
      expect(rewards.lastEffect).toBe(fancies.filter((fancy) => fancy !== null).at(-1));
      expect(rewards.lastWasFancy).toBe(fancies[199] !== null);
    });

    it('pick the next effect from all but the last', () => {
      const random = createRandom(5);
      for (const last of FANCY_EFFECTS) {
        for (let i = 0; i < 50; i += 1) {
          const effect = nextEffect(random, last);
          expect(effect).not.toBe(last);
          expect(FANCY_EFFECTS).toContain(effect);
        }
      }
    });

    it('replay the same effects for the same seed', () => {
      expect(play(300, 42).fancies).toEqual(play(300, 42).fancies);
    });

    it('leave the cheers where they were', () => {
      expect(play(100).cheers.flatMap((cheer, i) => (cheer === null ? [] : [i + 1]))).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    });
  });

  it('replays the same phrases for the same seed', () => {
    expect(play(100, 42).cheers).toEqual(play(100, 42).cheers);
  });

  it('makes a stream of its own, unlike the letters’ stream for the same seed', () => {
    for (const seed of [0, 1, 1234, -5, 2 ** 31]) {
      const letters = createRandom(seed);
      const rewards = rewardsRandom(seed);
      const a = Array.from({ length: 8 }, () => letters.next());
      const b = Array.from({ length: 8 }, () => rewards.next());
      expect(b).not.toEqual(a);
      // Nor is it the letters' stream a few draws on.
      expect(a).not.toContain(b[0]);
    }
    expect(rewardsSeed(1234)).toBe(rewardsSeed(1234));
    expect(rewardsSeed(1234)).not.toBe(rewardsSeed(1235));
  });

  it('needs an integer seed', () => {
    expect(() => rewardsSeed(1.5)).toThrow(RangeError);
  });
});
