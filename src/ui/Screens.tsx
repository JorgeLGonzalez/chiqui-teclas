import { useEffect, useMemo, useState } from 'react';
import type { EventBus } from '../game/bus';
import { normalizeKey } from '../logic/input';
import type { RunParams } from '../logic/runParams';
import { useAppSelector, useAppStore } from '../state/hooks';
import { CheerBanner } from './CheerBanner';
import { createGameControl } from './gameControl';
import { GameOver } from './GameOver';
import { Hud } from './Hud';
import { IdlePause } from './IdlePause';
import { KeyboardHint } from './KeyboardHint';
import { Pause } from './Pause';
import { Setup } from './Setup';
import { StickerBook } from './StickerBook';
import { StickerToast } from './StickerToast';
import { Title } from './Title';
import { useText } from './useText';
import './screens.css';

/**
 * Every React screen over the play scene (SPEC: Screens; Input). The session
 * status picks the screen, except that Title can open Setup.
 *
 * React owns Space and Esc. Space starts a game from Title, the sticker book
 * or game over and resumes from Pause (or "¿Sigues ahí?", when the game paused
 * itself because nobody was playing); Esc pauses, or closes Setup or the
 * sticker book. A hidden tab or a window
 * that loses focus pauses too. The scene handles only letter keys.
 */
export function Screens({ bus, run }: { bus: EventBus; run: RunParams }) {
  const store = useAppStore();
  const status = useAppSelector((state) => state.session.status);
  const pauseReason = useAppSelector((state) => state.session.pauseReason);
  const language = useAppSelector((state) => state.settings.language);
  const text = useText();
  const [setupOpen, setSetupOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const { seed, speed } = run;
  const control = useMemo(() => createGameControl(store, bus, { seed, speed }), [store, bus, seed, speed]);
  const inSetup = setupOpen && status === 'idle';
  const inBook = bookOpen && status === 'idle';

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = text.title;
  }, [language, text.title]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = normalizeKey(event);
      if (inSetup) {
        // Setup has a text box and checkboxes, which need Space for themselves.
        if (command.kind === 'escape') {
          event.preventDefault();
          setSetupOpen(false);
        }
        return;
      }
      if (inBook && command.kind === 'escape') {
        event.preventDefault();
        setBookOpen(false);
        return;
      }
      if (command.kind === 'escape') {
        event.preventDefault();
        control.pause();
      } else if (command.kind === 'space') {
        // Also keeps a focused button from being clicked by the same Space.
        event.preventDefault();
        const current = store.getState().session.status;
        if (current === 'paused') {
          control.resume();
        } else {
          // A game from the sticker book comes back to the title screen.
          setBookOpen(false);
          control.start();
        }
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) control.pause();
    };
    const onBlur = () => control.pause();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [control, store, inSetup, inBook]);

  return (
    <div className="screens">
      <KeyboardHint bus={bus} />
      <CheerBanner bus={bus} />
      <StickerToast />
      {(status === 'playing' || status === 'paused') && <Hud onPause={control.pause} />}
      {status === 'idle' &&
        (inSetup ? (
          <Setup onDone={() => setSetupOpen(false)} />
        ) : inBook ? (
          <StickerBook onDone={() => setBookOpen(false)} />
        ) : (
          <Title onPlay={control.start} onSetup={() => setSetupOpen(true)} onStickers={() => setBookOpen(true)} />
        ))}
      {status === 'paused' &&
        (pauseReason === 'idle' ? (
          <IdlePause onResume={control.resume} onQuit={control.quit} />
        ) : (
          <Pause onResume={control.resume} onQuit={control.quit} />
        ))}
      {status === 'over' && <GameOver onPlayAgain={control.start} onQuit={control.quit} />}
    </div>
  );
}
