/**
 * Writes the garden's plants to `public/garden/` (`npm run garden`).
 * The plants themselves are drawn in `garden.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANTS, type PlantName } from './garden.ts';

const dir = join(import.meta.dirname, '..', 'public', 'garden');
mkdirSync(dir, { recursive: true });
for (const name of Object.keys(PLANTS) as PlantName[]) {
  const plant = PLANTS[name]();
  writeFileSync(join(dir, `${name}.svg`), plant.svg);
  console.log(`public/garden/${name}.svg: ${plant.width} by ${plant.height}, ${plant.svg.length} bytes`);
}
