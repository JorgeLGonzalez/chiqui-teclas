/**
 * Writes the garden's plants and the coquí to `public/garden/` (`npm run garden`).
 * The plants, the coquí, the butterfly and the parrot are drawn in `garden.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PICTURES } from './garden.ts';

const dir = join(import.meta.dirname, '..', 'public', 'garden');
mkdirSync(dir, { recursive: true });
for (const [name, draw] of Object.entries(PICTURES)) {
  const plant = draw();
  writeFileSync(join(dir, `${name}.svg`), plant.svg);
  console.log(`public/garden/${name}.svg: ${plant.width} by ${plant.height}, ${plant.svg.length} bytes`);
}
