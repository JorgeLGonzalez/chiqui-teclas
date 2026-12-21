/**
 * Writes the sticker book's stickers to `public/stickers/` (`npm run stickers`).
 * They are drawn in `stickers.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STICKER_PICTURES } from './stickers.ts';

const dir = join(import.meta.dirname, '..', 'public', 'stickers');
mkdirSync(dir, { recursive: true });
for (const [name, draw] of Object.entries(STICKER_PICTURES)) {
  const picture = draw();
  writeFileSync(join(dir, `${name}.svg`), picture.svg);
  console.log(`public/stickers/${name}.svg: ${picture.width} by ${picture.height}, ${picture.svg.length} bytes`);
}
