import { useRef, type CSSProperties } from 'react';
import { HUD } from '../config';
import { hudSpots, type Rect } from '../logic/layout';
import { keyboardRows } from '../logic/keyboard';
import { useAppSelector } from '../state/hooks';
import { ProgressBar } from './ProgressBar';
import { useSize } from './useSize';
import { useText } from './useText';

/**
 * The in-game HUD (SPEC: Screens, Play): the score, the level, small, for a
 * parent, and the progress bar toward the next level, for her.
 *
 * With a keyboard on screen (the hint, or tap mode's keys) they sit in the
 * keyboard's bottom row, beside the keys, with no words: the score and the
 * progress bar right of M, and the level left of Z, as a sprout and its
 * number (one plant a level, as in the garden). Screen readers still hear
 * "Puntos" and "Nivel". With no keyboard they sit in the top-left corner,
 * with their words, as before.
 *
 * Reto's lives show as the scene's clouds rather than hearts (SPEC: Rewards,
 * Weather), so here they are only read out to screen readers. In tap mode it
 * also has a pause button, since there's no Esc to press.
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const text = useText();
  const score = useAppSelector((state) => state.session.score);
  const level = useAppSelector((state) => state.session.level);
  const lives = useAppSelector((state) => state.session.lives);
  const keyboard = useAppSelector((state) => state.session.keyboard);
  const hasEnye = useAppSelector((state) => state.settings.hasEnye);
  // Only while playing: paused, the Pause screen has its own buttons.
  const pauseButton = useAppSelector((state) => state.session.tapMode && state.session.status === 'playing');
  const layer = useRef<HTMLDivElement>(null);
  const size = useSize(layer);

  const livesLine = lives !== null && (
    <div className="hud-lives visually-hidden">
      {text.lives}: {lives}
    </div>
  );
  const spots =
    keyboard !== 'none' && size !== null && size.width > 0 && size.height > 0
      ? hudSpots(size.width, size.height, keyboard, keyboardRows(hasEnye))
      : null;

  return (
    <>
      <div ref={layer} className="hud-layer">
        {spots === null ? (
          <div className="hud hud-corner" data-place="corner">
            <div className="hud-score" data-testid="hud-score">
              <span className="hud-label">{text.score}</span> {score}
            </div>
            <div className="hud-level" data-testid="hud-level">
              {text.level} {level}
            </div>
            <ProgressBar />
            {livesLine}
          </div>
        ) : (
          <div className="hud hud-keyboard" data-place="keyboard">
            <div className="hud-spot hud-score-spot" style={scoreStyle(spots.score, score)} data-testid="hud-score-spot">
              <div className="hud-score" data-testid="hud-score">
                <span className="visually-hidden">{text.score} </span>
                {score}
              </div>
              <div className="hud-bar" style={{ fontSize: barFont(spots.score) }}>
                <ProgressBar />
              </div>
            </div>
            <div className="hud-spot hud-level-spot" style={levelStyle(spots.level)} data-testid="hud-level-spot">
              <SproutIcon />
              <div className="hud-level" data-testid="hud-level">
                <span className="visually-hidden">{text.level} </span>
                {level}
              </div>
            </div>
            {livesLine}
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

/** A spot's place on the screen. */
function place(rect: Rect): CSSProperties {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/** The score's spot: its number as big as half the key's height, narrower if its digits need it. */
function scoreStyle(rect: Rect, score: number): CSSProperties {
  const digits = Math.max(3, String(score).length);
  return { ...place(rect), fontSize: Math.min(rect.height * HUD.scoreOfKey, (rect.width * 0.9) / (digits * 0.62)) };
}

/** The progress bar's size: its five segments (about 5.2 em) fill most of the spot's width. */
function barFont(rect: Rect): number {
  return Math.min(rect.height * HUD.barOfKey, (rect.width * 0.92) / 5.2);
}

/** The level's spot: the sprout over its number, both as big as the narrow spot lets them be. */
function levelStyle(rect: Rect): CSSProperties {
  return { ...place(rect), fontSize: Math.min(rect.height * HUD.levelOfKey, rect.width * 0.62) };
}

function SproutIcon() {
  // A sprout, the garden's sign for a level: drawn, so it looks the same everywhere.
  return (
    <svg className="hud-sprout" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 22 V11" stroke="#5fae4a" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M12 13 C 6 13 3 9 3 4 C 8 4 12 7 12 13 Z" fill="#7cc95f" stroke="#1f3a5f" strokeWidth="1.4" />
      <path d="M12 11 C 17 11 21 8 21 3 C 16 3 12 6 12 11 Z" fill="#7cc95f" stroke="#1f3a5f" strokeWidth="1.4" />
    </svg>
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
