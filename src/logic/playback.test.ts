import { describe, expect, it } from 'vitest';
import { SOUND_EFFECTS } from '../config';
import { PLAYGROUND_STRINGS } from '../ui/strings';
import { ALL_LETTERS } from './letters';
import { LEVEL_UP_SHOWS } from './levelUpShows';
import { isScreenPlayback, PLAYBACK, PLAYBACK_GROUPS } from './playback';
import { FANCY_EFFECTS } from './rewards';

const items = PLAYBACK_GROUPS.flatMap((group) => PLAYBACK[group]);
const ids = items.map((item) => item.id);

describe('the playground’s menu', () => {
  it('has every letter’s name, fancy hit, cheer, level-up show and sound, once', () => {
    for (const letter of ALL_LETTERS) expect(ids).toContain(`name-${letter}`);
    for (const effect of FANCY_EFFECTS) expect(ids).toContain(`fancy-${effect}`);
    for (const show of LEVEL_UP_SHOWS) expect(ids).toContain(`levelUp-${show}`);
    for (const cue of Object.keys(SOUND_EFFECTS)) expect(ids).toContain(`sound-${cue}`);
    for (const at of [10, 20, 30, 40]) expect(ids).toContain(`cheer-${at}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has a different name for each in its group, in both languages, and none left over', () => {
    for (const strings of [PLAYGROUND_STRINGS.es, PLAYGROUND_STRINGS.en]) {
      for (const group of PLAYBACK_GROUPS) {
        const names = PLAYBACK[group].map((item) => strings.items[item.id]);
        expect(new Set(names).size).toBe(names.length);
      }
      expect(Object.keys(strings.items).sort()).toEqual([...ids].sort());
    }
  });

  it('leaves only the letters’ names, the sticker and the pause screen to React, and gives each time to finish', () => {
    expect(items.filter((item) => isScreenPlayback(item.play)).map((item) => item.id)).toEqual([
      ...ALL_LETTERS.map((letter) => `name-${letter}`),
      'sticker',
      'pause',
    ]);
    for (const { ms } of items) expect(ms).toBeGreaterThan(500);
  });
});
