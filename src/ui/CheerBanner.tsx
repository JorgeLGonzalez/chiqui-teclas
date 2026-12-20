import { useEffect, useRef, useState } from 'react';
import { LOOK, REWARDS } from '../config';
import type { EventBus } from '../game/bus';
import { cheerBand, keyboardKind } from '../logic/layout';
import type { CheerPhrase } from '../logic/rewards';
import { useAppSelector } from '../state/hooks';
import { cheerText } from './strings';
import { useSize } from './useSize';

/** The cheer showing now; `id` tells one cheer from the next with the same phrase. */
interface Shown {
  readonly phrase: CheerPhrase;
  readonly id: number;
}

/**
 * The last cheer, from the scene's `cheer` events, for `REWARDS.bannerMs`.
 * Cleared when a game starts or is quit.
 */
function useCheer(bus: EventBus): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    let id = 0;
    let timer: number | undefined;
    const clear = () => {
      window.clearTimeout(timer);
      setShown(null);
    };
    const stops = [
      bus.on('cheer', ({ phrase }) => {
        window.clearTimeout(timer);
        id += 1;
        setShown({ phrase, id });
        timer = window.setTimeout(() => setShown(null), REWARDS.bannerMs);
      }),
      bus.on('start', clear),
      bus.on('quit', clear),
    ];
    return () => {
      window.clearTimeout(timer);
      for (const stop of stops) stop();
    };
  }, [bus]);
  return shown;
}

/** Whether the device asks for reduced motion. */
function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The cheer's banner (SPEC: Rewards, Cheer every 10 hits): the phrase from
 * the string table, big, in the letters' colors and outline, in the middle
 * of the play area below the sun, for about 1.5 seconds. It pops in, then
 * fades out; with reduced motion it only fades. It takes no taps or clicks,
 * so a key of the tap keyboard under it still works.
 *
 * Always mounted, so it hears every `cheer`. It listens on the bus, as the
 * keyboard hint does for `targetChanged`; nothing about it is in Redux.
 */
export function CheerBanner({ bus }: { bus: EventBus }) {
  const shown = useCheer(bus);
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);
  const language = useAppSelector((state) => state.settings.language);
  const tapMode = useAppSelector((state) => state.session.tapMode);
  const hintOn = useAppSelector((state) => state.settings.keyboardHint);

  const banner = (() => {
    if (shown === null || size === null || size.width <= 0 || size.height <= 0) return null;
    const band = cheerBand(size.width, size.height, keyboardKind(hintOn, tapMode));
    const fontSize = Math.min(
      Math.min(size.width, size.height) * REWARDS.bannerOfShorterSide,
      (band.bottom - band.top) * REWARDS.bannerOfBand,
      REWARDS.bannerMostPx,
    );
    const text = cheerText(shown.phrase, language);
    return (
      <div className="cheer-band" style={{ top: band.top, height: band.bottom - band.top }}>
        <Banner key={shown.id} text={text} fontSize={fontSize} />
      </div>
    );
  })();

  return (
    <div ref={layer} className="cheer-layer" role="status" aria-live="polite">
      {banner}
    </div>
  );
}

/** The phrase, each letter in the next letter color, popping in and fading out. */
function Banner({ text, fontSize }: { text: string; fontSize: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof element.animate !== 'function') return;
    const { bannerMs, bannerInMs, bannerFadeMs, bannerStartScale, bannerOvershoot } = REWARDS;
    const inAt = bannerInMs / bannerMs;
    const fadeAt = (bannerMs - bannerFadeMs) / bannerMs;
    const still = reducedMotion();
    const animation = element.animate(
      still
        ? [
            { opacity: 0 },
            { opacity: 1, offset: inAt },
            { opacity: 1, offset: fadeAt },
            { opacity: 0 },
          ]
        : [
            { opacity: 0, scale: String(bannerStartScale) },
            { opacity: 1, scale: String(bannerOvershoot), offset: inAt * 0.7 },
            { opacity: 1, scale: '1', offset: inAt },
            { opacity: 1, scale: '1', offset: fadeAt },
            { opacity: 0, scale: '1' },
          ],
      { duration: bannerMs, easing: 'ease-out', fill: 'forwards' },
    );
    return () => animation.cancel();
  }, []);

  let colored = 0;
  const words = text.split(' ').map((word, w) => (
    // A word never breaks across lines; the phrase wraps between words.
    <span key={w} className="cheer-word">
      {[...word].map((char, i) => {
        const color = LOOK.letterColors[colored % LOOK.letterColors.length];
        const tilt = colored % 2 === 0 ? -4 : 3;
        colored += 1;
        return (
          <span key={i} className="cheer-letter" style={{ color, rotate: `${tilt}deg` }}>
            {char}
          </span>
        );
      })}
    </span>
  ));
  return (
    <p ref={ref} className="cheer-banner" style={{ fontSize }}>
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">{words.flatMap((word, i) => (i === 0 ? [word] : [' ', word]))}</span>
    </p>
  );
}
