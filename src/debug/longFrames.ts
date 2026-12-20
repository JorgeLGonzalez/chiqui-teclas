/**
 * The long-frame log (SPEC: Built for AI agents, Long frames), on with
 * `?debug=1`. It times the gap between animation frames, and writes any gap
 * over `DEBUG.longFrameMs` as one line, with the bus events since the frame
 * before, such as
 * `[chiqui] {"longFrame":{"ms":640,"events":[{"seq":41,"name":"hit"},{"seq":42,"name":"speak"}]}}`.
 * A gap that long is the page's main thread blocked, which freezes the game
 * (issue #52), and its events say what the game was doing just before.
 *
 * A freeze is a long frame among normal ones, so it logs only a long frame
 * whose frame before was normal: a hidden page or preview pane draws about
 * one frame a second, even while it says it is visible, and those gaps
 * aren't freezes. It also skips frames while the debug clock is held or the
 * page is hidden, since `step()` runs a long stretch of game in one go.
 */
import { LOG_PREFIX, type DebugEvent, type EventLog } from './eventLog';

/** A long frame: how long the gap before it was, and the bus events in that gap. */
export interface LongFrame {
  readonly ms: number;
  readonly events: readonly DebugEvent[];
}

/** Where frames come from: `requestAnimationFrame` in the app. */
export interface FrameSource {
  /** Calls `callback` at the next frame with its time in milliseconds; returns an id for `cancel`. */
  request(callback: (time: number) => void): number;
  cancel(id: number): void;
  /** Whether the page is hidden now. */
  hidden(): boolean;
}

export interface LongFrameLogOptions {
  readonly log: Pick<EventLog, 'since' | 'lastSeq'>;
  readonly frames: FrameSource;
  /** Whether the debug clock is held. */
  readonly clockHeld: () => boolean;
  readonly thresholdMs: number;
  /** How many long frames to keep for `latest()`. */
  readonly kept: number;
  /** Writes one line; `console.log` in the app. */
  readonly write: (line: string) => void;
}

export interface LongFrameLog {
  /** The long frames kept, oldest first. */
  latest(): LongFrame[];
  stop(): void;
}

export function createLongFrameLog({ log, frames, clockHeld, thresholdMs, kept, write }: LongFrameLogOptions): LongFrameLog {
  const longFrames: LongFrame[] = [];
  let last: number | null = null;
  /** The frame before was long too: the page is drawing few frames, not frozen. */
  let lastWasLong = false;
  let seqBefore = log.lastSeq;
  let id = frames.request(onFrame);

  function onFrame(time: number) {
    const long = last !== null && time - last > thresholdMs;
    if (last !== null && long && !lastWasLong && !clockHeld() && !frames.hidden()) {
      const frame: LongFrame = { ms: Math.round(time - last), events: log.since(seqBefore) };
      longFrames.push(frame);
      if (longFrames.length > kept) longFrames.splice(0, longFrames.length - kept);
      const events = frame.events.map(({ seq, name }) => ({ seq, name }));
      write(`${LOG_PREFIX} ${JSON.stringify({ longFrame: { ms: frame.ms, events } })}`);
    }
    last = time;
    lastWasLong = long;
    seqBefore = log.lastSeq;
    id = frames.request(onFrame);
  }

  return {
    latest: () => [...longFrames],
    stop: () => frames.cancel(id),
  };
}
