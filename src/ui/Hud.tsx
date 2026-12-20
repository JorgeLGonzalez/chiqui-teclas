import { useAppSelector } from '../state/hooks';
import { useText } from './useText';

/**
 * The in-game corner: the score (SPEC: Screens, Play). Reto's lives show as
 * the scene's clouds rather than hearts (SPEC: Rewards, Weather), so here
 * they are only read out to screen readers.
 */
export function Hud() {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const lives = useAppSelector((state) => state.session.lives);
  return (
    <div className="hud">
      <div className="hud-score" aria-label={`${text.score}: ${score}`}>
        <span className="hud-label">{text.score}</span> {score}
      </div>
      {lives !== null && (
        <div className="hud-lives visually-hidden">
          {text.lives}: {lives}
        </div>
      )}
    </div>
  );
}
