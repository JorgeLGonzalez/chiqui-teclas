/**
 * Writes the synthesized sound effects to `public/sounds/` (`npm run sounds`).
 * The sounds themselves are made in `sounds.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE_RATE, SOUNDS, toWav, type SoundName } from './sounds.ts';

const dir = join(import.meta.dirname, '..', 'public', 'sounds');
mkdirSync(dir, { recursive: true });
for (const name of Object.keys(SOUNDS) as SoundName[]) {
  const wav = toWav(SOUNDS[name]);
  writeFileSync(join(dir, `${name}.wav`), wav);
  console.log(`public/sounds/${name}.wav: ${(SOUNDS[name].length / SAMPLE_RATE).toFixed(2)} s, ${wav.length} bytes`);
}
