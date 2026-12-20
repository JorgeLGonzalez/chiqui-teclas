import { MODES } from '../config';
import { useAppSelector } from '../state/hooks';
import { useText } from './useText';

/** The in-game corner: the score, and hearts for the lives left in Reto (SPEC: Screens, Play). */
export function Hud() {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const lives = useAppSelector((state) => state.session.lives);
  const mode = useAppSelector((state) => state.session.mode);
  const startingLives = MODES[mode].lives ?? 0;
  return (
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
  );
}
