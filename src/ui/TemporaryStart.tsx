import { useEffect, type CSSProperties } from 'react';
import type { EventBus } from '../game/bus';
import { normalizeKey } from '../logic/input';
import type { RunParams } from '../logic/runParams';
import { useAppSelector, useAppStore } from '../state/hooks';
import { paused, resumed, started } from '../state/sessionSlice';
import { activeLetters } from '../state/settingsSlice';
import { STRINGS } from './strings';

/**
 * A stand-in for the screens until task 7 (SPEC: Screens; Input). Space
 * starts a game in the saved mode, Esc pauses, and Space resumes. A hidden
 * tab or a window that loses focus pauses too. It shows one line of plain
 * text for each state, and the score while playing.
 *
 * React owns Space and Esc: it updates the session slice and tells the scene
 * through the bus. The scene handles only letter keys.
 */
export function TemporaryStart({ bus, run }: { bus: EventBus; run: RunParams }) {
  const { seed, speed } = run;
  const store = useAppStore();
  const session = useAppSelector((state) => state.session);
  const text = STRINGS[useAppSelector((state) => state.settings.language)];

  useEffect(() => {
    const pause = () => {
      if (store.getState().session.status !== 'playing') return;
      store.dispatch(paused());
      bus.emit('pause');
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const command = normalizeKey(event);
      if (command.kind === 'escape') {
        event.preventDefault();
        pause();
      } else if (command.kind === 'space') {
        event.preventDefault();
        const { session, settings } = store.getState();
        if (session.status === 'idle' || session.status === 'over') {
          // The scene reads these settings once, now, and never the store.
          store.dispatch(started(settings.mode));
          bus.emit('start', {
            mode: settings.mode,
            letters: activeLetters(settings),
            letterCase: settings.letterCase,
            seed,
            speed,
          });
        } else if (session.status === 'paused') {
          store.dispatch(resumed());
          bus.emit('resume');
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) pause();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [bus, store, seed, speed]);

  const score = `${text.score}: ${session.score}`;
  const lives = session.lives === null ? '' : ` · ${text.lives}: ${session.lives}`;

  let lines: string[];
  switch (session.status) {
    case 'idle':
      lines = [text.title, text.pressSpaceToPlay];
      break;
    case 'paused':
      lines = [text.paused, text.pressSpaceToResume];
      break;
    case 'over':
      lines = [text.gameOver, score, text.pressSpaceToPlayAgain];
      break;
    case 'playing':
      lines = [];
      break;
  }

  return (
    <div style={overlay}>
      {session.status !== 'idle' && <div style={corner}>{score + lives}</div>}
      {lines.length > 0 && (
        <div style={center}>
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}

const overlay: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  fontFamily: 'sans-serif',
  color: '#ffffff',
  textShadow: '0 0 4px #1f3a5f, 0 0 4px #1f3a5f',
};

const corner: CSSProperties = { position: 'absolute', top: 12, left: 16, fontSize: 24 };

const center: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 16,
  fontSize: 40,
  textAlign: 'center',
};
