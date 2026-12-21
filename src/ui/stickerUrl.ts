import type { StickerName } from '../logic/stickers';

/** A sticker's picture, drawn by `scripts/stickers.ts`, under the site's base path. */
export function stickerUrl(sticker: StickerName): string {
  return `${import.meta.env.BASE_URL}stickers/${sticker}.svg`;
}
