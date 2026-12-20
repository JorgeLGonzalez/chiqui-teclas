import { FullScreenButton } from './FullScreenButton';
import { SpaceBarPicture } from './SpaceBarPicture';
import { useText } from './useText';

/**
 * The pause screen (SPEC: Screens, Pause). Space resumes (handled by
 * `Screens`), as does the Keep playing button; the other button leaves the
 * game for Title, which is how a parent ends Relajado. A parent who held Esc
 * to leave full screen lands here and can go back in from the corner button.
 */
export function Pause({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  const text = useText();
  return (
    <div className="screen scrim">
      <FullScreenButton />
      <div className="card">
        <h2>{text.paused}</h2>
        <div className="press-space">
          <SpaceBarPicture label={text.spaceBar} />
          <p>{text.pressSpaceToResume}</p>
        </div>
        <div className="button-row">
          <button type="button" className="big-button play-button" onClick={onResume}>
            <span aria-hidden="true">▶</span> {text.resume}
          </button>
          <button type="button" className="big-button quiet-button" onClick={onQuit}>
            <span aria-hidden="true">⌂</span> {text.backToTitle}
          </button>
        </div>
      </div>
    </div>
  );
}
