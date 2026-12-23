import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speech } from '../audio/speech';
import { PLAYGROUND } from '../config';
import type { EventBus } from '../game/bus';
import { playLayout } from '../logic/layout';
import { letterName, type Language } from '../logic/letterNames';
import { ALL_LETTERS, toLetter } from '../logic/letters';
import { isScreenPlayback, PLAYBACK, PLAYBACK_GROUPS, type PlaybackGroup, type PlaybackItem } from '../logic/playback';
import type { RunParams } from '../logic/runParams';
import { nextSticker } from '../logic/stickers';
import { useAppSelector, useAppStore } from '../state/hooks';
import { started } from '../state/sessionSlice';
import { languageChanged } from '../state/settingsSlice';
import { stickerEarned } from '../state/stickersSlice';
import { CheerBanner } from './CheerBanner';
import { createGameControl } from './gameControl';
import { GameOver } from './GameOver';
import { IdlePause } from './IdlePause';
import { Pause } from './Pause';
import { StickerToast } from './StickerToast';
import { LANGUAGE_NAMES, PLAYGROUND_STRINGS } from './strings';
import { useSize } from './useSize';
import './screens.css';

/**
 * The playground (SPEC: Built for AI agents, Playground), at
 * `?playground=1`: a menu that plays back any reward, celebration, weather,
 * screen or sound, one at a time or a whole group in turn. It runs the real
 * play scene, started with no letters falling, and sits where the keyboard
 * goes, so it covers nothing it plays. A letter typed on a physical keyboard
 * says its name, whichever group shows. `main.tsx` gives it a store that
 * saves nothing.
 */
export function Playground({ bus, run }: { bus: EventBus; run: RunParams }) {
  const store = useAppStore();
  const language = useAppSelector((state) => state.settings.language);
  const status = useAppSelector((state) => state.session.status);
  const pauseReason = useAppSelector((state) => state.session.pauseReason);
  const strings = PLAYGROUND_STRINGS[language];
  const otherLanguage: Language = language === 'es' ? 'en' : 'es';
  const [group, setGroup] = useState<PlaybackGroup>('letters');
  /** The one playing now, and whether the rest of its group comes after it. */
  const [playing, setPlaying] = useState<{ readonly item: PlaybackItem; readonly all: boolean; readonly turn: number } | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);
  const { seed, speed } = run;
  const control = useMemo(() => createGameControl(store, bus, { seed, speed }), [store, bus, seed, speed]);

  const start = useCallback(() => {
    store.dispatch(started('relaxed', false, PLAYGROUND.startLevel, 'tap'));
    bus.emit('start', {
      mode: 'relaxed',
      startLevel: PLAYGROUND.startLevel,
      letters: ALL_LETTERS,
      letterCase: store.getState().settings.letterCase,
      keyboard: 'tap',
      hintFades: true,
      sound: true,
      seed,
      speed,
      playground: true,
    });
  }, [store, bus, seed, speed]);

  useEffect(() => {
    start();
  }, [start]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = strings.title;
  }, [language, strings.title]);

  const play = (item: PlaybackItem, all = false) => {
    setPlaying((last) => ({ item, all, turn: (last?.turn ?? 0) + 1 }));
    const earn = () => {
      store.dispatch(stickerEarned({ sticker: nextSticker(store.getState().stickers), reason: 'run' }));
    };
    if (!isScreenPlayback(item.play)) {
      bus.emit('playback', item.play);
      // Game over with a long row of stickers, the most it has to fit.
      if (item.play.kind === 'gameOver') {
        while (store.getState().session.stickers.length < PLAYGROUND.gameOverStickers) earn();
      }
    } else if (item.play.kind === 'sticker') {
      earn();
    } else if (item.play.kind === 'letterName') {
      // As Setup's "Probar" does: at once, inside the tap or key press, and even after the voice gave up.
      speech.test(letterName(item.play.letter, language), language, () => undefined);
    } else {
      control.pause();
    }
  };

  // When one is done, the next of its group, if they're all playing.
  const playNext = useRef<() => void>(() => undefined);
  useEffect(() => {
    playNext.current = () => {
      if (playing === null) return;
      const items = PLAYBACK[group];
      const next = playing.all ? items[items.indexOf(playing.item) + 1] : undefined;
      if (next === undefined) setPlaying(null);
      else play(next, true);
    };
  });
  useEffect(() => {
    if (playing === null) return;
    const timer = window.setTimeout(() => playNext.current(), playing.item.ms);
    return () => window.clearTimeout(timer);
  }, [playing]);

  // A letter typed on a physical keyboard says its name, unless a screen is up over the menu.
  const typed = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    typed.current = (event) => {
      if (status !== 'playing' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const letter = [...event.key].length === 1 ? toLetter(event.key) : null;
      const item = PLAYBACK.names.find(({ id }) => id === `name-${letter}`);
      if (item !== undefined) play(item);
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => typed.current(event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const items = PLAYBACK[group];
  const [first] = items;
  const playHeight = size === null ? 0 : playLayout(size.width, size.height, 'tap').playHeight;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div className="screens" ref={layer}>
      <CheerBanner bus={bus} />
      <StickerToast />
      {size !== null && (
        <section className="playground" aria-label={strings.title} style={{ height: size.height - playHeight }}>
          <div className="playground-tabs">
            {PLAYBACK_GROUPS.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === group}
                onClick={() => {
                  setPlaying(null);
                  setGroup(name);
                }}
              >
                {strings.groups[name]}
              </button>
            ))}
            <button
              type="button"
              className="playground-language"
              lang={otherLanguage}
              onClick={() => store.dispatch(languageChanged(otherLanguage))}
            >
              {LANGUAGE_NAMES[otherLanguage]}
            </button>
            <a href={import.meta.env.BASE_URL}>{strings.leave}</a>
          </div>
          {still && <p>{strings.reducedMotion}</p>}
          <div className="playground-items">
            {/* The screens each wait for a tap, so they don't play in turn. */}
            {group !== 'screens' &&
              first !== undefined &&
              (playing?.all === true ? (
                <button type="button" className="playground-all" onClick={() => setPlaying(null)}>
                  <span aria-hidden="true">■</span> {strings.stop}
                </button>
              ) : (
                <button type="button" className="playground-all" onClick={() => play(first, true)}>
                  <span aria-hidden="true">▶</span> {strings.all}
                </button>
              ))}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                data-item={item.id}
                data-playing={playing?.item === item || undefined}
                onClick={() => play(item)}
              >
                {strings.items[item.id]}
              </button>
            ))}
          </div>
        </section>
      )}
      {status === 'over' && <GameOver onPlayAgain={start} onQuit={start} />}
      {status === 'paused' &&
        (pauseReason === 'idle' ? (
          <IdlePause onResume={control.resume} onQuit={control.resume} />
        ) : (
          <Pause onResume={control.resume} onQuit={control.resume} />
        ))}
    </div>
  );
}
