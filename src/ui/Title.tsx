import { useEffect } from 'react';
import { speech } from '../audio/speech';
import { LOOK } from '../config';
import { STICKER_NAMES, stickersCollected } from '../logic/stickers';
import { selectTapMode } from '../state/deviceSlice';
import { useAppSelector } from '../state/hooks';
import { BuildStamp } from './BuildStamp';
import { FullScreenButton } from './FullScreenButton';
import { SpaceBarPicture } from './SpaceBarPicture';
import { stickerUrl } from './stickerUrl';
import { useText } from './useText';

/**
 * The title screen (SPEC: Screens, Title). Space starts the game (the key is
 * handled by `Screens`); the Play button does the same with a tap, the
 * gear opens Setup, the sticker button opens the sticker book, and the corner
 * button goes full screen (kid mode).
 *
 * The voice says "Press Space to play" when it appears, unless Setup turned
 * the voice off; on a page that hasn't had a key press or click yet, it says
 * it just after the first one that doesn't start the game. In tap mode it
 * says "Tap to play" instead, on screen too, with no Space bar picture.
 */
export function Title({ onPlay, onSetup, onStickers }: { onPlay: () => void; onSetup: () => void; onStickers: () => void }) {
  const text = useText();
  const language = useAppSelector((state) => state.settings.language);
  const voiceOn = useAppSelector((state) => state.settings.voiceTiming !== 'off');
  const tapMode = useAppSelector(selectTapMode);
  const prompt = tapMode ? text.tapToPlay : text.pressSpaceToPlay;
  const collected = useAppSelector((state) => stickersCollected(state.stickers));
  // Leaving the Title stops the prompt, so the first letter's name isn't kept waiting.
  useEffect(() => (voiceOn ? speech.sayWhenAllowed(prompt, language) : undefined), [voiceOn, prompt, language]);
  return (
    <div className="screen title-screen">
      <FullScreenButton />
      <button type="button" className="corner-button gear-button" aria-label={text.openSetup} title={text.openSetup} onClick={onSetup}>
        <GearIcon />
      </button>
      <h1 className="game-title" aria-label={text.title}>
        <ColorfulLetters text={text.title} />
      </h1>
      <div className="press-space">
        {!tapMode && <SpaceBarPicture label={text.spaceBar} />}
        <p>{prompt}</p>
      </div>
      <button type="button" className="big-button play-button" onClick={onPlay}>
        <span aria-hidden="true">▶</span> {text.play}
      </button>
      <button type="button" className="big-button quiet-button sticker-book-button" onClick={onStickers}>
        <img src={stickerUrl('coqui')} alt="" />
        {text.stickerBook}
        <span className="sticker-book-button-count" data-testid="title-sticker-count">
          {collected}/{STICKER_NAMES.length}
        </span>
      </button>
      <BuildStamp className="title-build-stamp" />
    </div>
  );
}

/** Each letter in the next of the falling letters' colors, tilted a little this way and that. */
function ColorfulLetters({ text }: { text: string }) {
  let colored = 0;
  return [...text].map((char, i) => {
    if (char === ' ') return ' ';
    const color = LOOK.letterColors[colored % LOOK.letterColors.length];
    const tilt = colored % 2 === 0 ? -4 : 3;
    colored += 1;
    return (
      <span key={i} className="title-letter" aria-hidden="true" style={{ color, rotate: `${tilt}deg` }}>
        {char}
      </span>
    );
  });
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
