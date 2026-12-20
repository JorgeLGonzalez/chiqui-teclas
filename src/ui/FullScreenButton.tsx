import { useEffect, useSyncExternalStore } from 'react';
import { canGoFullScreen, enterFullScreen, exitFullScreen, isFullScreen, releaseKeyboard } from './fullScreen';
import { useText } from './useText';

function subscribe(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const getIsFullScreen = () => isFullScreen(document);

/**
 * Kid mode's button, in the top-left corner of Title and Pause (SPEC: Kid
 * mode). It goes full screen with the keyboard locked, or back out. It is
 * left out where the browser has no full screen, such as iPhone Safari.
 */
export function FullScreenButton() {
  const text = useText();
  const fullScreen = useSyncExternalStore(subscribe, getIsFullScreen, () => false);

  // Holding Esc leaves full screen without this button; drop the lock then too.
  useEffect(() => {
    if (!fullScreen) releaseKeyboard(navigator);
  }, [fullScreen]);

  if (!canGoFullScreen(document)) return null;
  const label = fullScreen ? text.exitFullScreen : text.fullScreen;
  return (
    <button
      type="button"
      className="corner-button full-screen-button"
      aria-label={label}
      title={label}
      onClick={() => void (fullScreen ? exitFullScreen(document, navigator) : enterFullScreen(document, navigator))}
    >
      <FullScreenIcon inward={fullScreen} />
    </button>
  );
}

/** Four corner brackets, pointing out to go full screen and in to leave it. */
function FullScreenIcon({ inward }: { inward: boolean }) {
  const corner = inward ? 'M6 18 H18 V6' : 'M6 18 V6 H18';
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        {[0, 90, 180, 270].map((angle) => (
          <path key={angle} d={corner} transform={`rotate(${angle} 24 24)`} />
        ))}
      </g>
    </svg>
  );
}
