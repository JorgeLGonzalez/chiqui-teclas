import { useEffect, useRef, useState } from 'react';
import { LEVEL_UP, PROGRESS_BAR, REWARDS } from '../config';
import { useAppSelector } from '../state/hooks';
import { useText } from './useText';

/** How many segments the bar has: one for each cheer on the way to a level-up. */
export const SEGMENTS = LEVEL_UP.hitsPerLevel / REWARDS.hitsPerCheer;

/**
 * How full each segment is, from 0 to 1, for `towardLevel` hits toward the
 * next level: every hit fills a tenth of the segment it's in, and each 10th
 * hit completes one.
 */
export function segmentFills(towardLevel: number): number[] {
  return Array.from({ length: SEGMENTS }, (_, i) =>
    Math.min(Math.max((towardLevel - i * REWARDS.hitsPerCheer) / REWARDS.hitsPerCheer, 0), 1),
  );
}

/**
 * The bar toward the next level, in the HUD under the level (SPEC: Rewards,
 * Progress bar): five segments of 10 hits. A level-up fills the last one,
 * and the bar stays full through the celebration before it empties.
 */
export function ProgressBar() {
  const text = useText();
  const towardLevel = useAppSelector((state) => state.session.towardLevel);
  const level = useAppSelector((state) => state.session.level);
  const full = useFullAfterLevelUp(level);
  const shown = full ? LEVEL_UP.hitsPerLevel : towardLevel;
  return (
    <div
      className="progress-bar"
      role="progressbar"
      aria-label={text.toNextLevel}
      aria-valuemin={0}
      aria-valuemax={LEVEL_UP.hitsPerLevel}
      aria-valuenow={shown}
      data-testid="progress-bar"
      data-full={full || undefined}
    >
      {segmentFills(shown).map((fill, i) => (
        <span key={i} className="progress-segment" data-done={fill === 1 || undefined}>
          <span className="progress-fill" style={{ width: `${fill * 100}%` }} />
        </span>
      ))}
    </div>
  );
}

/** Whether the level just went up, for `PROGRESS_BAR.fullMs`: the bar shows full until then. */
function useFullAfterLevelUp(level: number): boolean {
  const last = useRef(level);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const rose = level > last.current;
    last.current = level;
    if (!rose) {
      setFull(false);
      return;
    }
    setFull(true);
    const timer = window.setTimeout(() => setFull(false), PROGRESS_BAR.fullMs);
    return () => window.clearTimeout(timer);
  }, [level]);
  return full;
}
