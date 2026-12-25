/**
 * Makes voice clips from one long recording of a person reading a list aloud
 * (SPEC: Audio, Spoken letters). Needs `ffmpeg` (Homebrew).
 *
 *   npm run voice:import -- es letters                  prints what to read
 *   npm run voice:import -- es letters recording.m4a    splits it into drafts to listen to
 *   npm run voice:import -- es letters --save           puts the drafts in the game
 *
 * The drafts go in `voice-drafts/`, which git ignores: anything in
 * `public/voice/` is public once pushed, so saving is a separate step.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { clipFile, type VoiceClip } from '../src/audio/voiceClips.ts';
import type { Language } from '../src/logic/letterNames.ts';
import { findTakes, loudness, padTakes, readingList, SECTIONS, SLICE_MS, sliceLevels, type Section } from './takes.ts';

const RATE = 44_100;
/** How loud every clip ends up, in dB, about the level of the Mac's clips; peaks stay under `PEAK`. */
const LOUDNESS = -18;
const PEAK = -1;

const USAGE = `Usage: npm run voice:import -- <es|en> <${SECTIONS.join('|')}> [recording] [--drop 5,9] [--pause 400] [--save]`;

const root = join(import.meta.dirname, '..');
const voiceDir = join(root, 'public', 'voice');
const recordedList = join(import.meta.dirname, 'recorded-voice.json');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { drop: { type: 'string' }, pause: { type: 'string', default: '400' }, save: { type: 'boolean', default: false } },
    });
  } catch (error) {
    return fail(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
  }
}

const { values, positionals } = readArgs();
const [languageArg, sectionArg, recording, ...extra] = positionals;
const language: Language = languageArg === 'es' || languageArg === 'en' ? languageArg : fail(USAGE);
const section: Section = SECTIONS.find((name) => name === sectionArg) ?? fail(USAGE);
const pauseMs = Number(values.pause);
const drop = values.drop === undefined ? [] : values.drop.split(',').map(Number);
if (extra.length > 0 || (recording !== undefined && values.save)) fail(USAGE);
if (!(pauseMs > 0) || !drop.every((number) => Number.isInteger(number) && number > 0)) fail(USAGE);

const clips = readingList(language, section);
const drafts = join(root, 'voice-drafts', `${language}-${section}`);
const draftFile = (clip: VoiceClip) => join(drafts, `${clip.key}.mp3`);

if (values.save) save();
else if (recording === undefined) printList();
else split(recording);

function printList() {
  console.log(`Read these ${clips.length} aloud, in order, with about a second of quiet after each:\n`);
  for (const clip of clips) console.log(`  ${clip.text}`);
}

function save() {
  if (!clips.every((clip) => existsSync(draftFile(clip)))) {
    fail(`There is no full set of drafts in ${relative(root, drafts)}. Split a recording first.`);
  }
  for (const clip of clips) copyFileSync(draftFile(clip), join(voiceDir, clipFile(clip)));
  const recorded = JSON.parse(readFileSync(recordedList, 'utf8')) as string[];
  const all = [...new Set([...recorded, ...clips.map(clipFile)])].sort();
  writeFileSync(recordedList, `${JSON.stringify(all, null, 2)}\n`);
  console.log(`Saved ${clips.length} clips in public/voice/${language}/. They become public when they are pushed.`);
}

function split(file: string) {
  if (!existsSync(file)) fail(`No such file: ${file}`);
  const pcm = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-af', 'highpass=f=80', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'],
    { maxBuffer: 2 ** 30 },
  );
  // Copied, since a Buffer may start at an odd byte.
  const samples = new Int16Array(new Uint8Array(pcm).buffer);
  const levels = sliceLevels(samples, RATE);
  const takes = padTakes(findTakes(levels, clips.length, { pauseMs, drop }), levels.length);
  const matched = takes.length === clips.length;

  rmSync(drafts, { recursive: true, force: true });
  mkdirSync(drafts, { recursive: true });
  const size = (RATE * SLICE_MS) / 1000;
  const rows = Array.from({ length: Math.max(takes.length, clips.length) }, (_, i): Row => {
    const clip = clips[i];
    const take = takes[i];
    const now = clip && readFileSync(join(voiceDir, clipFile(clip)));
    if (!take) return { text: clip?.text ?? '', now };
    const audio = encode(samples.subarray(take.start * size, take.end * size), levels.slice(take.start, take.end));
    if (matched) writeFileSync(draftFile(clip), audio);
    return { text: clip?.text ?? '', label: take.label, at: (take.start * SLICE_MS) / 1000, audio, now };
  });
  const page = join(drafts, 'review.html');
  writeFileSync(page, reviewPage(rows, matched));

  console.log(`Found ${takes.length} of ${clips.length} takes for ${language} ${section}.`);
  const hurried = rows.filter((row) => row.label && /[a-z]$/.test(row.label));
  if (hurried.length > 0) {
    console.log(`Split at a short pause, so listen to these first: ${hurried.map((row) => `${row.label} (${row.text})`).join(', ')}`);
  }
  console.log(`Listen: ${relative(root, page)}`);
  if (matched) {
    console.log(`If they all match: npm run voice:import -- ${language} ${section} --save`);
  } else {
    console.log(
      takes.length > clips.length
        ? 'Too many: find the coughs and retakes on the page and leave them out with --drop 5,9, or raise --pause if a phrase was cut in two.'
        : 'Too few: record it again with longer pauses, or drop fewer.',
    );
    process.exitCode = 1;
  }
}

/** An MP3 of a take at the clips' loudness, with short fades so it never clicks. */
function encode(samples: Int16Array, levels: readonly number[]): Buffer {
  const peak = 20 * Math.log10(samples.reduce((top, sample) => Math.max(top, Math.abs(sample)), 1) / 32768);
  const gain = Math.min(LOUDNESS - loudness(levels), PEAK - peak);
  const seconds = samples.length / RATE;
  const filters = `volume=${gain.toFixed(2)}dB,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, seconds - 0.04).toFixed(3)}:d=0.04`;
  return execFileSync(
    'ffmpeg',
    ['-v', 'error', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', filters, '-ar', '22050', '-b:a', '48k', '-f', 'mp3', '-'],
    { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) },
  );
}

interface Row {
  readonly text: string;
  readonly label?: string;
  /** Where the take starts in the recording, in seconds. */
  readonly at?: number;
  readonly audio?: Buffer;
  /** The clip the game has now. */
  readonly now?: Buffer;
}

function reviewPage(rows: readonly Row[], matched: boolean): string {
  const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const button = (name: string, kind: string, audio?: Buffer) =>
    audio ? `<button class="${kind}" data-audio="data:audio/mpeg;base64,${audio.toString('base64')}">▶ ${name}</button>` : '';
  const body = rows.map(
    (row) =>
      `<tr><td>${row.label ?? ''}</td><th>${escape(row.text) || '(nothing left to match)'}</th><td>${row.at?.toFixed(1) ?? ''}</td>` +
      `<td>${button('Recorded', 'new', row.audio)}</td><td>${button('Now', 'now', row.now)}</td></tr>`,
  );
  const note = matched
    ? 'Check that each recorded take says its phrase.'
    : 'The takes don’t match the list, so nothing can be saved yet. From the first wrong one on, every phrase is off.';
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Voice review: ${language} ${section}</title>
<style>
  body { font: 17px system-ui; max-width: 720px; margin: 24px auto; padding: 0 16px; color: #222; background: #fff; }
  table { border-collapse: collapse; width: 100%; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #ddd; text-align: left; }
  button { font: inherit; padding: 8px 12px; border: 1px solid #888; border-radius: 8px; background: #fff; color: #222; cursor: pointer; }
  .new { background: #176b43; color: #fff; }
  .playing { outline: 3px solid #e39b00; }
</style>
<h1>Voice review: ${language} ${section}</h1>
<p>${note}</p>
<p><button id="play-all" class="new">▶ Play all recorded</button> <button id="stop-all">Stop</button></p>
<table>
<tr><th>Take</th><th>Phrase</th><th>Second</th><th></th><th></th></tr>
${body.join('\n')}
</table>
<script>
  const player = new Audio();
  let queue = [];
  const clear = () => document.querySelectorAll('.playing').forEach((b) => b.classList.remove('playing'));
  const play = (b) => { clear(); b.classList.add('playing'); player.src = b.dataset.audio; player.play(); };
  const stopAll = () => { queue = []; player.pause(); clear(); };
  document.querySelectorAll('[data-audio]').forEach((b) => { b.onclick = () => { queue = []; play(b); }; });
  player.onended = () => { clear(); setTimeout(() => { if (queue.length) play(queue.shift()); }, 350); };
  document.getElementById('play-all').onclick = () => {
    queue = [...document.querySelectorAll('.new[data-audio]')];
    if (queue.length) play(queue.shift());
  };
  document.getElementById('stop-all').onclick = stopAll;
</script>
</html>
`;
}
