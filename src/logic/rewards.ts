/**
 * Rewards for catching letters (SPEC: Rewards; Cheer every 10 hits). Pure:
 * each function returns a new state. The play scene's `Round` keeps one and
 * reports a cheer as an event; the scene, React and the voice show and say it.
 *
 * - A cheer comes each time the hits toward the next level reach a multiple
 *   of `REWARDS.hitsPerCheer`, and on the level-up: each segment of the
 *   progress bar she fills (SPEC: Rewards, Progress bar). The round decides,
 *   since it counts those hits; `isCheerHit` is the rule.
 * - Its phrase rotates through `CHEER_PHRASES` without repeating the last one.
 * - About 1 other hit in 8 is fancy (SPEC: Rewards, Fancy hits): never two
 *   in a row, and never a cheer's hit, which has its stars. Its effect is any
 *   of `FANCY_EFFECTS` but the last one.
 * - A level-up's show is any of `LEVEL_UP_SHOWS` but the last one.
 *
 * Choices that look random (which phrase, whether a hit is fancy and which
 * effect) come from a seeded stream of their own, made from the game's seed
 * by `rewardsRandom()`, so they never take a draw from the letters' stream:
 * a given seed drops the same letters with or without rewards.
 */
import { REWARDS } from '../config';
import { nextLevelUpShow, type LevelUpShow } from './levelUpShows';
import { createRandom, type Random } from './random';

/** The cheer phrases, by key; the string table has each one's words in both languages. */
export const CHEER_PHRASES = ['great', 'fantastic', 'star', 'fast', 'keepGoing', 'eso'] as const;
export type CheerPhrase = (typeof CHEER_PHRASES)[number];

/** What a fancy hit's letter does in place of the normal pop; the scene draws each. */
export const FANCY_EFFECTS = ['spinBounce', 'balloon', 'fireworks', 'jelly', 'butterfly', 'snack'] as const;
export type FancyEffect = (typeof FANCY_EFFECTS)[number];

export interface Rewards {
  /** Hits this game. */
  readonly hits: number;
  /** The last cheer's phrase, or null before the first. */
  readonly lastPhrase: CheerPhrase | null;
  /** The last fancy hit's effect, or null before the first. */
  readonly lastEffect: FancyEffect | null;
  /** The last level-up's show, or null before the first. */
  readonly lastShow: LevelUpShow | null;
  /** Whether the last hit was fancy, so this one can't be. */
  readonly lastWasFancy: boolean;
}

export interface HitReward {
  readonly rewards: Rewards;
  /** The phrase when this hit is a cheer, otherwise null. */
  readonly cheer: CheerPhrase | null;
  /** The effect when this hit is fancy, otherwise null. Never both a cheer and fancy. */
  readonly fancy: FancyEffect | null;
}

/** The rewards at the start of a game: no hits, no cheer or fancy hit yet. */
export function startRewards(): Rewards {
  return { hits: 0, lastPhrase: null, lastEffect: null, lastShow: null, lastWasFancy: false };
}

/**
 * Mixes the game's seed into the seed of the rewards' own stream. The mix
 * (a fixed salt, then a 32-bit hash finalizer) keeps it from simply running
 * alongside the letters' stream a few draws apart.
 */
export function rewardsSeed(gameSeed: number): number {
  if (!Number.isInteger(gameSeed)) {
    throw new RangeError(`Seed must be an integer, got ${gameSeed}`);
  }
  let h = (gameSeed ^ 0x5bd1e995) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The rewards' own random stream for a game, made from the game's seed. */
export function rewardsRandom(gameSeed: number): Random {
  return createRandom(rewardsSeed(gameSeed));
}

/**
 * Whether a hit is a cheer: it brought the hits toward the next level to 10,
 * 20, 30 or 40 (`towardLevel`, after the hit), or it leveled up.
 */
export function isCheerHit(towardLevel: number, leveledUp: boolean): boolean {
  return leveledUp || (towardLevel > 0 && towardLevel % REWARDS.hitsPerCheer === 0);
}

/** The next cheer's phrase: any one but `last`, each equally likely. */
export function nextPhrase(random: Random, last: CheerPhrase | null): CheerPhrase {
  return random.pick(CHEER_PHRASES.filter((phrase) => phrase !== last));
}

/** The next fancy hit's effect: any one but `last`, each equally likely. */
export function nextEffect(random: Random, last: FancyEffect | null): FancyEffect {
  return random.pick(FANCY_EFFECTS.filter((effect) => effect !== last));
}

/** A level-up: its show. Draws once from `random`. */
export function rewardAtLevelUp(rewards: Rewards, random: Random): { readonly rewards: Rewards; readonly show: LevelUpShow } {
  const show = nextLevelUpShow(random, rewards.lastShow);
  return { rewards: { ...rewards, lastShow: show }, show };
}

/**
 * A hit: one more for the game's count, and then one of
 *
 * - a cheer with a new phrase, when `cheer` says so (see `isCheerHit`);
 * - a fancy effect, with a chance of `REWARDS.fancy.chance`, unless the last
 *   hit was fancy;
 * - nothing else.
 *
 * Draws from `random` on a cheer (the phrase) and on a hit that may be fancy
 * (whether it is, and its effect when it is); not on the hit after a fancy one.
 */
export function rewardAfterHit(rewards: Rewards, random: Random, cheer: boolean): HitReward {
  const hits = rewards.hits + 1;
  if (cheer) {
    const phrase = nextPhrase(random, rewards.lastPhrase);
    return { rewards: { ...rewards, hits, lastPhrase: phrase, lastWasFancy: false }, cheer: phrase, fancy: null };
  }
  if (rewards.lastWasFancy || random.next() >= REWARDS.fancy.chance) {
    return { rewards: { ...rewards, hits, lastWasFancy: false }, cheer: null, fancy: null };
  }
  const fancy = nextEffect(random, rewards.lastEffect);
  return { rewards: { ...rewards, hits, lastEffect: fancy, lastWasFancy: true }, cheer: null, fancy };
}
