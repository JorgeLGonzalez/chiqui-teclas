import { describe, expect, it } from 'vitest';
import { REWARDS } from '../config';
import { createRandom } from './random';
import {
  CHEER_PHRASES,
  isCheerHit,
  nextPhrase,
  rewardAfterHit,
  rewardsRandom,
  rewardsSeed,
  startRewards,
  type CheerPhrase,
  type Rewards,
} from './rewards';

/** Plays `count` hits from the start; returns each hit's cheer (or null) and the rewards after. */
function play(count: number, seed = 7): { cheers: (CheerPhrase | null)[]; rewards: Rewards } {
  const random = rewardsRandom(seed);
  let rewards = startRewards();
  const cheers: (CheerPhrase | null)[] = [];
  for (let i = 0; i < count; i += 1) {
    const result = rewardAfterHit(rewards, random);
    rewards = result.rewards;
    cheers.push(result.cheer);
  }
  return { cheers, rewards };
}

describe('rewards', () => {
  it('starts with no hits and no phrase', () => {
    expect(startRewards()).toEqual({ hits: 0, lastPhrase: null });
  });

  it('cheers on hits 10, 20, 30… and on no other', () => {
    expect(REWARDS.hitsPerCheer).toBe(10);
    const { cheers, rewards } = play(45);
    const cheerHits = cheers.flatMap((cheer, i) => (cheer === null ? [] : [i + 1]));
    expect(cheerHits).toEqual([10, 20, 30, 40]);
    expect(rewards.hits).toBe(45);
  });

  it('knows which hit counts are cheers', () => {
    expect([0, 1, 9, 11, 19].map(isCheerHit)).toEqual([false, false, false, false, false]);
    expect([10, 20, 100].map(isCheerHit)).toEqual([true, true, true]);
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

  it('draws only on a cheer', () => {
    const random = rewardsRandom(11);
    const twin = rewardsRandom(11);
    let rewards = startRewards();
    for (let i = 0; i < 9; i += 1) rewards = rewardAfterHit(rewards, random).rewards;
    // Nine hits drew nothing, so the stream is still where its twin is.
    expect(random.next()).toBe(twin.next());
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
