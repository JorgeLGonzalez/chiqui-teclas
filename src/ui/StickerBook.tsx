import { useRef } from 'react';
import { speech } from '../audio/speech';
import { STICKERS } from '../config';
import { STICKER_NAMES, stickersCollected, type StickerName } from '../logic/stickers';
import { useAppSelector } from '../state/hooks';
import { stickerText } from './strings';
import { stickerUrl } from './stickerUrl';
import { useText } from './useText';

/** Whether the device asks for reduced motion. */
function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A tapped sticker wiggles. */
function wiggle(element: HTMLElement) {
  if (typeof element.animate !== 'function' || reducedMotion()) return;
  element.animate(
    [
      { rotate: '0deg', scale: '1' },
      { rotate: '-10deg', scale: '1.12', offset: 0.25 },
      { rotate: '8deg', scale: '1.12', offset: 0.55 },
      { rotate: '-4deg', scale: '1.05', offset: 0.8 },
      { rotate: '0deg', scale: '1' },
    ],
    { duration: STICKERS.wiggleMs, easing: 'ease-in-out' },
  );
}

/**
 * The sticker book (SPEC: Rewards, Sticker book; Screens), opened from the
 * title screen: every sticker in the book's order, in color with its name
 * once she has it (with "×2" and up for copies), and an empty slot for the
 * rest. Tapping a sticker she has wiggles it, and the voice says its name
 * unless Setup turned the voice off. Esc or the button goes back; Space
 * starts a game, as on the title screen (both handled by `Screens`).
 */
export function StickerBook({ onDone }: { onDone: () => void }) {
  const text = useText();
  const counts = useAppSelector((state) => state.stickers);
  const language = useAppSelector((state) => state.settings.language);
  const voiceOn = useAppSelector((state) => state.settings.voiceTiming !== 'off');
  const collected = stickersCollected(counts);
  const count = text.stickersCount
    .replace('{count}', String(collected))
    .replace('{total}', String(STICKER_NAMES.length));
  return (
    <div className="screen sticker-book-screen">
      <div className="sticker-book">
        <header className="sticker-book-header">
          <h2>{text.stickerBook}</h2>
          <p className="sticker-book-count" data-testid="sticker-count">
            {count}
          </p>
          <button type="button" className="big-button play-button done-button" onClick={onDone}>
            {text.backToTitle}
          </button>
        </header>
        <ul className="sticker-grid">
          {STICKER_NAMES.map((name) => (
            <Slot
              key={name}
              name={name}
              count={counts[name] ?? 0}
              label={stickerText(name, language)}
              notYet={text.stickerNotYet}
              onTap={() => {
                if (voiceOn) speech.say(stickerText(name, language), language);
              }}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

function Slot({
  name,
  count,
  label,
  notYet,
  onTap,
}: {
  name: StickerName;
  count: number;
  label: string;
  notYet: string;
  onTap: () => void;
}) {
  const picture = useRef<HTMLImageElement>(null);
  if (count === 0) {
    return (
      <li className="sticker-slot empty" data-sticker={name}>
        <span className="sticker-empty" aria-label={notYet}>
          ?
        </span>
      </li>
    );
  }
  return (
    <li className="sticker-slot" data-sticker={name} data-count={count}>
      <button
        type="button"
        className="sticker-button"
        onClick={() => {
          if (picture.current) wiggle(picture.current);
          onTap();
        }}
      >
        <img ref={picture} src={stickerUrl(name)} alt="" />
        <span className="sticker-name">{label}</span>
        {count > 1 && <span className="sticker-copies">×{count}</span>}
      </button>
    </li>
  );
}
