import { useEffect, useRef, useState } from 'react';
import { STICKERS } from '../config';
import type { StickerName } from '../logic/stickers';
import { useAppSelector } from '../state/hooks';
import { stickerUrl } from './stickerUrl';
import { useSize } from './useSize';
import { useText } from './useText';

/** Whether the device asks for reduced motion. */
function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The stickers earned this game that are still waiting to show, from the
 * `session` slice. Each shows for `STICKERS.toastMs`, then the next; a new
 * game or going back to the title screen drops the rest.
 */
function useToastQueue(): { sticker: StickerName; id: number } | null {
  const earned = useAppSelector((state) => state.session.stickers);
  const [shown, setShown] = useState(0);
  // A new game starts the list over, so it shows from the start again.
  const [list, setList] = useState(earned);
  if (list !== earned) {
    setList(earned);
    if (earned.length < shown) setShown(0);
  }
  const waiting = shown < earned.length;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setShown((count) => count + 1), STICKERS.toastMs);
    return () => window.clearTimeout(timer);
  }, [waiting, shown]);
  const sticker = earned[shown];
  return sticker === undefined ? null : { sticker, id: shown };
}

/**
 * A sticker earned during a game (SPEC: Rewards, Sticker book): it pops in at
 * the top of the screen, turning as it lands, with "¡Calcomanía nueva!" under
 * it, holds, then fades. With reduced motion it only fades in and out. It
 * takes no taps or clicks.
 */
export function StickerToast() {
  const toast = useToastQueue();
  const status = useAppSelector((state) => state.session.status);
  const text = useText();
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);
  const inGame = status === 'playing' || status === 'paused';
  const height = size === null ? 0 : Math.min(size.width, size.height) * STICKERS.toastOfShorterSide;
  return (
    <div ref={layer} className="sticker-toast-layer" role="status" aria-live="polite">
      {inGame && toast !== null && height > 0 && (
        <Toast key={toast.id} sticker={toast.sticker} height={height} label={text.newSticker} />
      )}
    </div>
  );
}

function Toast({ sticker, height, label }: { sticker: StickerName; height: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof element.animate !== 'function') return;
    const { toastMs, popTurn, tilt } = STICKERS;
    const animation = element.animate(
      reducedMotion()
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
        : [
            { opacity: 0, scale: '0.2', rotate: `${popTurn}deg` },
            { opacity: 1, scale: '1.15', rotate: `${tilt + 6}deg`, offset: 0.12 },
            { opacity: 1, scale: '1', rotate: `${tilt}deg`, offset: 0.2 },
            { opacity: 1, scale: '1', rotate: `${tilt}deg`, offset: 0.85 },
            { opacity: 0, scale: '0.8', rotate: `${tilt}deg` },
          ],
      { duration: toastMs, easing: 'ease-out', fill: 'forwards' },
    );
    return () => animation.cancel();
  }, []);
  return (
    <div ref={ref} className="sticker-toast" data-sticker={sticker}>
      <img src={stickerUrl(sticker)} alt="" style={{ height }} />
      <p style={{ fontSize: Math.max(16, height * 0.16) }}>{label}</p>
    </div>
  );
}
