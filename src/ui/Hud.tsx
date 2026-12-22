import { useAppSelector } from '../state/hooks';
import { ProgressBar } from './ProgressBar';
import { useText } from './useText';

/**
 * The in-game corner: the score, and the level under it, small, for a
 * parent (SPEC: Screens, Play), and the progress bar toward the next level
 * under them, for her. Reto's lives show as
 * the scene's clouds rather than hearts (SPEC: Rewards, Weather), so here
 * they are only read out to screen readers. In tap mode it also has a pause
 * button, since there's no Esc to press.
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const level = useAppSelector((state) => state.session.level);
  const lives = useAppSelector((state) => state.session.lives);
  // Only while playing: paused, the Pause screen has its own buttons.
  const pauseButton = useAppSelector((state) => state.session.tapMode && state.session.status === 'playing');
  return (
    <>
      <div className="hud">
        <div className="hud-score" aria-label={`${text.score}: ${score}`}>
          <span className="hud-label">{text.score}</span> {score}
        </div>
        <div className="hud-level" aria-label={`${text.level}: ${level}`} data-testid="hud-level">
          {text.level} {level}
        </div>
        <ProgressBar />
        {lives !== null && (
          <div className="hud-lives visually-hidden">
            {text.lives}: {lives}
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
