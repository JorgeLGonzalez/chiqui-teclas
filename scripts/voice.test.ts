import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clipFile, VOICE_CLIPS } from '../src/audio/voiceClips.ts';

describe('the recorded voice', () => {
  it('has a file in public/voice for every clip (npm run voice makes them)', () => {
    const dir = join(import.meta.dirname, '..', 'public', 'voice');
    const missing = VOICE_CLIPS.map(clipFile).filter((file) => !existsSync(join(dir, file)));
    expect(missing).toEqual([]);
  });

  it('lists as recorded by people only clips the game has', () => {
    const recorded = JSON.parse(readFileSync(join(import.meta.dirname, 'recorded-voice.json'), 'utf8')) as string[];
    const files = VOICE_CLIPS.map(clipFile);
    expect(recorded.filter((file) => !files.includes(file))).toEqual([]);
  });
});
