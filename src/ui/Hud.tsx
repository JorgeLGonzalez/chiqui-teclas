import { MODES } from '../config';
import { useAppSelector } from '../state/hooks';
import { useText } from './useText';

/**
 * The in-game corner: the score, and hearts for the lives left in Reto (SPEC:
 * Screens, Play). In tap mode it also has a pause button, since there's no
 * Esc to press.
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const lives = useAppSelector((state) => state.session.lives);
  const mode = useAppSelector((state) => state.session.mode);
  // Only while playing: paused, the Pause screen has its own buttons.
  const pauseButton = useAppSelector((state) => state.session.tapMode && state.session.status === 'playing');
  const startingLives = MODES[mode].lives ?? 0;
  return (
    <>
      <div className="hud">
        <div className="hud-score" aria-label={`${text.score}: ${score}`}>
          <span className="hud-label">{text.score}</span> {score}
        </div>
        {lives !== null && (
          <div className="hud-hearts" role="img" aria-label={`${text.lives}: ${lives}`}>
            {Array.from({ length: Math.max(startingLives, lives) }, (_, i) => (
              <span key={i} className={i < lives ? 'heart' : 'heart lost'} aria-hidden="true">
                ♥
              </span>
            ))}
          </div>
        )}
      </div>
      {pauseButton && (
        <button
          type="button"
          className="corner-button pause-button"
          aria-label={text.pause}
          title={text.pause}
          onClick={onPause}
        >
          <PauseIcon />
        </button>
      )}
    </>
  );
}

function PauseIcon() {
  // Two bars, drawn rather than an emoji so it looks the same everywhere.
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <g fill="currentColor">
        <rect x="11" y="9" width="9" height="30" rx="2.5" />
        <rect x="28" y="9" width="9" height="30" rx="2.5" />
      </g>
    </svg>
  );
}
