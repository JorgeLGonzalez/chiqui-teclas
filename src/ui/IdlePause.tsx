import { useEffect, type PointerEvent } from 'react';
import { speech } from '../audio/speech';
import { useAppSelector } from '../state/hooks';
import { SpaceBarPicture } from './SpaceBarPicture';
import { useText } from './useText';

/**
 * "¿Sigues ahí?" (SPEC: Screens, Nobody playing): the pause the game makes
 * by itself when nobody is playing. The voice asks the question when it
 * appears, unless Setup turned the voice off, and leaving the screen stops
 * it. Space resumes (handled by `Screens`), and so do the big "¡Sigo aquí!"
 * button and a tap anywhere on the screen but the button back to Title.
 * Out of tap mode it shows the Space bar, as the Pause screen does.
 */
export function IdlePause({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  const text = useText();
  const language = useAppSelector((state) => state.settings.language);
  const voiceOn = useAppSelector((state) => state.settings.voiceTiming !== 'off');
  const tapMode = useAppSelector((state) => state.session.tapMode);
  const question = text.stillThere;
  useEffect(() => (voiceOn ? speech.say(question, language) : undefined), [voiceOn, question, language]);
  // Any tap goes on: on pointer down, as the keyboard's keys do, so the
  // screen is gone before the finger lifts.
  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0) onResume();
  };
  return (
    <div className="screen scrim idle-screen" data-testid="idle-pause" onPointerDown={onPointerDown}>
      <div className="card" role="alertdialog" aria-labelledby="idle-question">
        <h2 id="idle-question">{question}</h2>
        <button type="button" className="big-button play-button im-here-button" onClick={onResume}>
          {text.imHere}
        </button>
        <div className="press-space">
          {!tapMode && <SpaceBarPicture label={text.spaceBar} />}
          <p>{tapMode ? text.tapToResume : text.pressSpaceToResume}</p>
        </div>
        <button
          type="button"
          className="big-button quiet-button"
          onClick={onQuit}
          // Not a tap to go on: this one leaves the game.
          onPointerDown={(event) => event.stopPropagation()}
        >
          <span aria-hidden="true">⌂</span> {text.backToTitle}
        </button>
      </div>
    </div>
  );
}
