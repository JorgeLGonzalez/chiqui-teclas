/**
 * Makes the recorded voice's clips (SPEC: Audio, Spoken letters) in
 * `public/voice/` with the Mac's system voices (`npm run voice`). macOS only:
 * it runs `say` for the speech and `ffmpeg` (Homebrew) to trim the silence
 * around it and write a small mono MP3, which every browser plays.
 *
 * The clips are a stopgap until people record them, which
 * `scripts/import-voice.ts` helps with. The clips people recorded are listed in
 * `scripts/recorded-voice.json`, and this leaves them alone.
 * `src/audio/voiceClips.ts` lists every clip.
 *
 * With arguments, it makes only the clips whose key starts with one of them,
 * so new clips don't remake the rest: `npm run voice -- level-`.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { VOICE_CLIPS, clipFile } from '../src/audio/voiceClips.ts';
import type { Language } from '../src/logic/letterNames.ts';

/** The Mac's voice for each language. */
const MAC_VOICES: Readonly<Record<Language, string>> = { es: 'Mónica', en: 'Samantha' };

/** Words a minute; about 0.9 of the voices' normal pace, a little slower for a young child. */
const RATE = 158;

/**
 * What a voice is given in place of a clip's text, where it says the text
 * wrong. Keyed by language and text.
 */
const SPOKEN: Readonly<Record<string, string>> = {};

/** Cuts the silence before and after the speech, then fades the last 20 ms so it never ends on a click. */
const TRIM = [
  'silenceremove=start_periods=1:start_threshold=-50dB',
  'areverse',
  'silenceremove=start_periods=1:start_threshold=-50dB',
  'afade=t=in:d=0.02',
  'areverse',
].join(',');

const out = join(import.meta.dirname, '..', 'public', 'voice');
const work = mkdtempSync(join(tmpdir(), 'chiqui-voice-'));
const prefixes = process.argv.slice(2);
const recorded = new Set(JSON.parse(readFileSync(join(import.meta.dirname, 'recorded-voice.json'), 'utf8')) as string[]);
const clips = VOICE_CLIPS.filter(
  (clip) => !recorded.has(clipFile(clip)) && (prefixes.length === 0 || prefixes.some((prefix) => clip.key.startsWith(prefix))),
);
if (recorded.size > 0) console.log(`Leaving the ${recorded.size} clips people recorded alone.`);
try {
  for (const clip of clips) {
    const aiff = join(work, `${clip.language}-${clip.key}.aiff`);
    const spoken = SPOKEN[`${clip.language}|${clip.text}`] ?? clip.text;
    execFileSync('say', ['-v', MAC_VOICES[clip.language], '-r', String(RATE), '-o', aiff, spoken]);
    const file = join(out, clipFile(clip));
    mkdirSync(dirname(file), { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-af', TRIM, '-ac', '1', '-ar', '22050', '-b:a', '48k', file]);
    console.log(`public/voice/${clipFile(clip)}: "${clip.text}", ${statSync(file).size} bytes`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
