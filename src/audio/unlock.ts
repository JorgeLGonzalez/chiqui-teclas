/**
 * Unlocks audio on the player's first key press, click or tap (SPEC: Audio).
 * Browsers start sound, and on iPad Safari speech too, only from inside a
 * user gesture. Anything that needs that adds an unlocker here; each gesture
 * runs every unlocker, synchronously inside the event handler, until it says
 * it's done.
 *
 * It keeps trying on every gesture rather than only the first, because on
 * iPad Safari a hardware-keyboard key press may not count as a gesture: then
 * the Title's Play button, a tap, is the gesture that unlocks. The listeners
 * are on the window in the capture phase, so they run before React or the
 * play scene handles the same event, and they never stop it.
 *
 * Sound effects add one in `createGame`; spoken letters (task 11) add theirs
 * the same way. No Phaser or React here.
 */

/**
 * Runs inside a user gesture. Returns true once it needs no more gestures, and
 * then it isn't run again.
 */
export type Unlocker = () => boolean;

export interface AudioUnlock {
  /** Runs `unlocker` on every key press, click or tap until it returns true. Returns a function that removes it. */
  add(unlocker: Unlocker): () => void;
}

/**
 * Events that count as a user gesture somewhere: Chrome takes keydown, mousedown
 * and pointerup, and iOS Safari takes touchend and click.
 */
export const GESTURE_EVENTS = ['keydown', 'mousedown', 'pointerup', 'touchend', 'click'] as const;

/**
 * Makes an unlock that listens on `target()`, from when the first unlocker is
 * added until the last is done or removed. `target` is called then, not now, so
 * importing this needs no window.
 */
export function createAudioUnlock(target: () => EventTarget): AudioUnlock {
  const unlockers = new Set<Unlocker>();
  let listeningOn: EventTarget | null = null;

  const onGesture = () => {
    for (const unlocker of [...unlockers]) {
      let done = false;
      try {
        done = unlocker();
      } catch (error) {
        console.warn('Chiqui Teclas: an audio unlocker failed.', error);
      }
      if (done) unlockers.delete(unlocker);
    }
    update();
  };

  const update = () => {
    if (unlockers.size > 0 && listeningOn === null) {
      listeningOn = target();
      for (const name of GESTURE_EVENTS) listeningOn.addEventListener(name, onGesture, { capture: true });
    } else if (unlockers.size === 0 && listeningOn !== null) {
      for (const name of GESTURE_EVENTS) listeningOn.removeEventListener(name, onGesture, { capture: true });
      listeningOn = null;
    }
  };

  return {
    add(unlocker) {
      unlockers.add(unlocker);
      update();
      return () => {
        unlockers.delete(unlocker);
        update();
      };
    },
  };
}

/** The page's one unlock, on the window. Tests make their own. */
export const audioUnlock: AudioUnlock = createAudioUnlock(() => window);

/**
 * An unlocker for a Web Audio context: inside the gesture it resumes the
 * context and plays one silent sample, which is what iOS Safari needs to let
 * the context make sound. Done once the context is running.
 */
export function webAudioUnlocker(context: () => AudioContext | null): Unlocker {
  return () => {
    const ctx = context();
    if (ctx === null || ctx.state === 'closed' || ctx.state === 'running') return true;
    ctx.resume().catch(() => undefined);
    const silence = ctx.createBufferSource();
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silence.connect(ctx.destination);
    silence.start(0);
    return false;
  };
}
