import { SpaceBarPicture } from './SpaceBarPicture';
import { useText } from './useText';

/**
 * The title screen (SPEC: Screens, Title). Space starts the game (the key is
 * handled by `Screens`); the Play button does the same with a tap, and the
 * gear opens Setup.
 */
export function Title({ onPlay, onSetup }: { onPlay: () => void; onSetup: () => void }) {
  const text = useText();
  return (
    <div className="screen title-screen">
      <button type="button" className="gear-button" aria-label={text.openSetup} title={text.openSetup} onClick={onSetup}>
        <GearIcon />
      </button>
      <h1 className="game-title">{text.title}</h1>
      <div className="press-space">
        <SpaceBarPicture label={text.spaceBar} />
        <p>{text.pressSpaceToPlay}</p>
      </div>
      <button type="button" className="big-button play-button" onClick={onPlay}>
        <span aria-hidden="true">▶</span> {text.play}
      </button>
    </div>
  );
}

function GearIcon() {
  // Eight teeth around a ring, drawn rather than an emoji so it looks the same everywhere.
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
      <g fill="currentColor">
        {teeth.map((angle) => (
          <rect key={angle} x="20" y="2" width="8" height="10" rx="2" transform={`rotate(${angle} 24 24)`} />
        ))}
        <circle cx="24" cy="24" r="15" />
      </g>
      <circle cx="24" cy="24" r="6" fill="#87ceeb" />
    </svg>
  );
}
