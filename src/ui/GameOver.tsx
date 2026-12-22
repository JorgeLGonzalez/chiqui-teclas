import { useAppSelector } from '../state/hooks';
import { stickerUrl } from './stickerUrl';
import { SpaceBarPicture } from './SpaceBarPicture';
import { useText } from './useText';

/**
 * The game-over screen, reached only in Reto (SPEC: Screens, Game over): the
 * score, the best score for the mode, the stickers earned this game (SPEC:
 * Rewards, Sticker book), and Space (or a tap) to play again. It's sized from
 * the screen's height, so it all fits however many stickers there are.
 */
export function GameOver({ onPlayAgain, onQuit }: { onPlayAgain: () => void; onQuit: () => void }) {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const best = useAppSelector((state) => state.records[state.session.mode]);
  const stickers = useAppSelector((state) => state.session.stickers);
  return (
    <div className="screen scrim">
      <div className="card game-over-card">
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
        {stickers.length > 0 && (
          <div className="new-stickers" data-testid="new-stickers" data-many={stickers.length > 7 || undefined}>
            <p>{text.newStickers}</p>
            <ul>
              {stickers.map((sticker, i) => (
                <li key={i}>
                  <img src={stickerUrl(sticker)} alt="" data-sticker={sticker} />
                </li>
              ))}
            </ul>
          </div>
        )}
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
