import { useEffect, useRef, useState } from 'react';
import { CELEBRATION, LOOK, REWARDS } from '../config';
import type { EventBus } from '../game/bus';
import { cheerBand } from '../logic/layout';
import type { CheerPhrase } from '../logic/rewards';
import { useAppSelector } from '../state/hooks';
import { cheerText, levelUpText } from './strings';
import { useSize } from './useSize';

/**
 * The cheer or level-up showing now, and for how long; `id` tells one from
 * the next with the same words.
 */
type Showing = (
  | { readonly kind: 'cheer'; readonly phrase: CheerPhrase }
  | { readonly kind: 'level'; readonly level: number }
) & { readonly ms: number };
type Shown = Showing & { readonly id: number };

/**
 * The last cheer, from the scene's `cheer` events, for `REWARDS.bannerMs`,
 * or the last level-up, for the celebration (`CELEBRATION.ms`). A level-up's
 * banner isn't replaced by its hit's cheer, which comes just after it.
 * Cleared when a game starts or is quit.
 */
function useCheer(bus: EventBus): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    let id = 0;
    let timer: number | undefined;
    /** Whether a level-up's banner shows, which a cheer doesn't replace. */
    let leveling = false;
    const clear = () => {
      window.clearTimeout(timer);
      leveling = false;
      setShown(null);
    };
    const show = (next: Showing) => {
      window.clearTimeout(timer);
      id += 1;
      leveling = next.kind === 'level';
      setShown({ ...next, id });
      timer = window.setTimeout(clear, next.ms);
    };
    const stops = [
      bus.on('cheer', ({ phrase }) => {
        if (!leveling) show({ kind: 'cheer', phrase, ms: REWARDS.bannerMs });
      }),
      bus.on('levelUp', ({ level }) => show({ kind: 'level', level, ms: CELEBRATION.ms })),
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
 * of the play area below the sun, for about 1.5 seconds. A level-up shows
 * "¡Nivel N!" the same way for its whole celebration (SPEC: Rewards,
 * Level-up celebration). It pops in, then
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
  const keyboard = useAppSelector((state) => state.session.keyboard);

  const banner = (() => {
    if (shown === null || size === null || size.width <= 0 || size.height <= 0) return null;
    const band = cheerBand(size.width, size.height, keyboard);
    const fontSize = Math.min(
      Math.min(size.width, size.height) * REWARDS.bannerOfShorterSide,
      (band.bottom - band.top) * REWARDS.bannerOfBand,
      REWARDS.bannerMostPx,
    );
    const text = shown.kind === 'cheer' ? cheerText(shown.phrase, language) : levelUpText(shown.level, language);
    return (
      <div className="cheer-band" style={{ top: band.top, height: band.bottom - band.top }}>
        <Banner key={shown.id} text={text} fontSize={fontSize} ms={shown.ms} />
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
function Banner({ text, fontSize, ms }: { text: string; fontSize: number; ms: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof element.animate !== 'function') return;
    const { bannerInMs, bannerFadeMs, bannerStartScale, bannerOvershoot } = REWARDS;
    const bannerMs = ms;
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
  }, [ms]);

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
