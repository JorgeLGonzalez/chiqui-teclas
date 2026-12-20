import { useAppSelector } from '../state/hooks';
import { SpaceBarPicture } from './SpaceBarPicture';
import { useText } from './useText';

/**
 * The game-over screen, reached only in Reto (SPEC: Screens, Game over): the
 * score, the best score for the mode, and Space (or a tap) to play again.
 */
export function GameOver({ onPlayAgain, onQuit }: { onPlayAgain: () => void; onQuit: () => void }) {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const best = useAppSelector((state) => state.records[state.session.mode]);
  return (
    <div className="screen scrim">
      <div className="card">
        <h2>{text.gameOver}</h2>
        <dl className="scores">
          <div>
            <dt>{text.score}</dt>
            <dd data-testid="final-score">{score}</dd>
          </div>
          <div>
            <dt>{text.bestScore}</dt>
            <dd data-testid="best-score">{best}</dd>
          </div>
        </dl>
        <div className="press-space">
          <SpaceBarPicture label={text.spaceBar} />
          <p>{text.pressSpaceToPlayAgain}</p>
        </div>
        <div className="button-row">
          <button type="button" className="big-button play-button" onClick={onPlayAgain}>
            <span aria-hidden="true">▶</span> {text.playAgain}
          </button>
          <button type="button" className="big-button quiet-button" onClick={onQuit}>
            <span aria-hidden="true">⌂</span> {text.backToTitle}
          </button>
        </div>
      </div>
    </div>
  );
}
