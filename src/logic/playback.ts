/**
 * The playground's menu (SPEC: Built for AI agents, Playground): everything
 * it can play back, in groups, and how long each takes, for playing a whole
 * group in turn. The lists come from the game's own (`FANCY_EFFECTS`,
 * `LEVEL_UP_SHOWS`, `SOUND_EFFECTS`), so a new one shows up here by itself,
 * and the string table won't compile until it has a name. Pure.
 */
import { CELEBRATION, PLAYGROUND, REWARDS, SOUND_EFFECTS, type SoundCue } from '../config';
import { ALL_LETTERS, type Letter } from './letters';
import { LEVEL_UP_SHOWS, type LevelUpShow } from './levelUpShows';
import { FANCY_EFFECTS, type FancyEffect } from './rewards';

const CHEERS = [10, 20, 30, 40] as const;
export type CheerAt = (typeof CHEERS)[number];

/** What the scene plays. */
export type ScenePlayback =
  | { readonly kind: 'hit'; readonly fancy: FancyEffect | null }
  | { readonly kind: 'cheer'; readonly at: CheerAt }
  | { readonly kind: 'levelUp'; readonly show: LevelUpShow }
  | { readonly kind: 'sound'; readonly cue: SoundCue }
  | { readonly kind: 'miss' | 'wrongKey' | 'calmDown' | 'grow' | 'wilt' | 'cloud' | 'rain' | 'sunny' | 'gameOver' | 'idle' };

/** What React plays: a sticker popping in, the pause screen, and the voice saying a letter's name. */
export type ScreenPlayback =
  | { readonly kind: 'sticker' | 'pause' }
  | { readonly kind: 'letterName'; readonly letter: Letter };
export type Playback = ScenePlayback | ScreenPlayback;

export type PlaybackId =
  | Exclude<Playback['kind'], 'cheer' | 'levelUp' | 'sound' | 'letterName'>
  | `name-${Letter}`
  | `fancy-${FancyEffect}`
  | `cheer-${CheerAt}`
  | `levelUp-${LevelUpShow}`
  | `sound-${SoundCue}`;

export interface PlaybackItem {
  readonly id: PlaybackId;
  readonly play: Playback;
  /** How long it takes, before the next one of its group. */
  readonly ms: number;
}

export const PLAYBACK_GROUPS = ['letters', 'names', 'cheers', 'levels', 'garden', 'screens', 'sounds'] as const;
export type PlaybackGroup = (typeof PLAYBACK_GROUPS)[number];

const { shortMs, gapMs } = PLAYGROUND;

function levelUpMs(show: LevelUpShow): number {
  return Math.max(CELEBRATION.ms, show === 'flowers' ? 0 : CELEBRATION.shows[show].ms) + gapMs;
}

/** The key that says `letter`'s name. */
function letterNameItem(letter: Letter): PlaybackItem {
  return { id: `name-${letter}`, play: { kind: 'letterName', letter }, ms: PLAYGROUND.nameMs };
}

const SOUND_CUES = Object.keys(SOUND_EFFECTS) as SoundCue[];

export const PLAYBACK: Readonly<Record<PlaybackGroup, readonly PlaybackItem[]>> = {
  letters: [
    { id: 'hit', play: { kind: 'hit', fancy: null }, ms: shortMs },
    ...FANCY_EFFECTS.map((fancy): PlaybackItem => ({
      id: `fancy-${fancy}`,
      play: { kind: 'hit', fancy },
      ms: PLAYGROUND.catchAfterMs + REWARDS.fancy.ms + gapMs,
    })),
    { id: 'miss', play: { kind: 'miss' }, ms: shortMs },
    { id: 'wrongKey', play: { kind: 'wrongKey' }, ms: shortMs },
    { id: 'calmDown', play: { kind: 'calmDown' }, ms: shortMs },
  ],
  names: ALL_LETTERS.map(letterNameItem),
  cheers: CHEERS.map((at): PlaybackItem => ({ id: `cheer-${at}`, play: { kind: 'cheer', at }, ms: PLAYGROUND.cheerMs })),
  levels: LEVEL_UP_SHOWS.map((show): PlaybackItem => ({
    id: `levelUp-${show}`,
    play: { kind: 'levelUp', show },
    ms: PLAYGROUND.catchAfterMs + levelUpMs(show),
  })),
  garden: [
    { id: 'grow', play: { kind: 'grow' }, ms: shortMs },
    { id: 'wilt', play: { kind: 'wilt' }, ms: shortMs },
    { id: 'cloud', play: { kind: 'cloud' }, ms: shortMs },
    { id: 'rain', play: { kind: 'rain' }, ms: PLAYGROUND.cheerMs },
    { id: 'sunny', play: { kind: 'sunny' }, ms: shortMs },
  ],
  screens: [
    { id: 'sticker', play: { kind: 'sticker' }, ms: shortMs },
    { id: 'gameOver', play: { kind: 'gameOver' }, ms: shortMs },
    { id: 'pause', play: { kind: 'pause' }, ms: shortMs },
    { id: 'idle', play: { kind: 'idle' }, ms: shortMs },
  ],
  sounds: SOUND_CUES.map((cue): PlaybackItem => ({ id: `sound-${cue}`, play: { kind: 'sound', cue }, ms: shortMs })),
};

/** Whether React plays it, rather than the scene. */
export function isScreenPlayback(play: Playback): play is ScreenPlayback {
  return play.kind === 'sticker' || play.kind === 'pause' || play.kind === 'letterName';
}
