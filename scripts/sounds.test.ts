import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE, SOUNDS, toWav, type SoundName } from './sounds.ts';

const dir = join(import.meta.dirname, '..', 'public', 'sounds');

describe('the sound effects', () => {
  it.each(Object.keys(SOUNDS) as SoundName[])('public/sounds/%s.wav is what the script makes', (name) => {
    // The committed files must come from this code, which is what CREDITS.md says.
    // The header must match exactly; a sample may be off by one step, in case
    // another machine's floating point rounds a hair differently.
    const committed = new Uint8Array(readFileSync(join(dir, `${name}.wav`)));
    const made = toWav(SOUNDS[name]);
    expect(committed.length).toBe(made.length);
    expect(committed.slice(0, 44)).toEqual(made.slice(0, 44));
    const a = new DataView(committed.buffer, committed.byteOffset);
    const b = new DataView(made.buffer);
    let largestDifference = 0;
    for (let offset = 44; offset < made.length; offset += 2) {
      largestDifference = Math.max(largestDifference, Math.abs(a.getInt16(offset, true) - b.getInt16(offset, true)));
    }
    expect(largestDifference).toBeLessThanOrEqual(1);
  });

  it.each(Object.keys(SOUNDS) as SoundName[])('%s is short and starts and ends silent', (name) => {
    const samples = SOUNDS[name];
    expect(samples.length / SAMPLE_RATE).toBeLessThan(1.5);
    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(0.01);
    expect(Math.abs(samples[samples.length - 1] ?? 1)).toBeLessThan(0.01);
  });
});

describe('toWav', () => {
  it('writes a mono 16-bit PCM header', () => {
    const wav = toWav(new Float64Array([0, 1, -1]));
    const view = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav.slice(8, 16))).toBe('WAVEfmt ');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(6);
    expect([view.getInt16(44, true), view.getInt16(46, true), view.getInt16(48, true)]).toEqual([0, 32767, -32767]);
  });
});
