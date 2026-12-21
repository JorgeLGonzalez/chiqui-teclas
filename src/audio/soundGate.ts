/**
 * Decides whether a sound effect may play now, and, in the `idle` mode of
 * `?sfx=` (the default with `?voice=tts`; SPEC: Debug, Audio switches),
 * puts the Web Audio context to sleep between sound effects. It knows only
 * the sound effects, so with the recorded voice, which shares the context,
 * it can cut a clip short.
 *
 * Why: on the owner's iPad, while the game's Web Audio context is running,
 * every utterance of the voice ends with the page frozen for about 0.8 s, and
 * the next utterance often doesn't start (issue #52). With no Web Audio, none
 * of that happens. With the context suspended between sound effects, the
 * iPad neither freezes nor drops utterances. The recorded voice, which plays
 * through Web Audio and never uses the browser's speech, made it unneeded.
 *
 * No Phaser here: the scene asks the gate, and `createGame` makes it.
 */

/** The part of an AudioContext the gate uses. */
export interface GateContext {
  readonly state: string;
  /** Seconds of audio the context has played; it stands still while the context sleeps. */
  readonly currentTime: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

export interface SoundGate {
  /** Whether a sound effect may play now. A context still locked (no gesture yet) says no. */
  canPlay(): boolean;
  /** A sound effect `ms` long just started. */
  played(ms: number): void;
  /** Whether a gesture has let the context run, so it needs no more unlocking. */
  unlocked(): boolean;
  /**
   * Runs inside a key press, click or tap, once unlocked. The `idle` gate
   * wakes a sleeping context there, as iOS may wake one only for a gesture,
   * and the sound the key press brings plays as soon as it can.
   */
  gesture(): void;
  /** Stops its timers. */
  stop(): void;
}

export interface GateDeps {
  /** The context, or null for audio with none (HTML5 audio, or none at all). */
  context(): GateContext | null;
  now(): number;
  /** Runs `run` after `ms`; returns a function that cancels it. */
  schedule(run: () => void, ms: number): () => void;
  /** Runs `run` every `ms`; returns a function that stops it. */
  every(run: () => void, ms: number): () => void;
  /** Says what the gate did to the context (woke it, how long that took, put it to sleep), for the debug log. */
  note?(text: string): void;
}

/** The usual gate: a sound plays once the context runs, and the context is left running. */
export function runningGate(context: () => GateContext | null): SoundGate {
  return {
    canPlay() {
      const ctx = context();
      return ctx === null || ctx.state === 'running';
    },
    played() {},
    unlocked() {
      const ctx = context();
      return ctx === null || ctx.state === 'running';
    },
    gesture() {},
    stop() {},
  };
}

/**
 * The `idle` gate: once a gesture has unlocked the context, it is suspended
 * whenever no sound effect is playing, `marginMs` after the last one ends,
 * and woken for the next. `checkMs` also suspends a context a gesture woke
 * with no sound to play.
 *
 * A sound's end is counted on the context's own clock, which stands still
 * while it sleeps. Waking can take a while (on an iPad, longer than a pop
 * lasts), and a sound asked for meanwhile only starts once the context runs;
 * counted on the wall clock, its time would run out before it was heard, and
 * the context would be put back to sleep as soon as it woke.
 *
 * A context that says it runs but whose clock stands still for `checkMs`
 * (seen on the iPad, after which it never slept again) is noted as stuck and
 * put to sleep, so the next sound wakes it afresh.
 */
export function sleepingGate(deps: GateDeps, marginMs: number, checkMs: number): SoundGate {
  let unlocked = false;
  /** The context time, in seconds, when the last sound asked for ends plus the margin. */
  let busyUntil = 0;
  /** When the wake still pending began, or null. A wake that never settles is tried again after `checkMs * 4`. */
  let wakingSince: number | null = null;
  let cancelSleep: () => void = () => undefined;
  const note = (text: string) => deps.note?.(text);

  /** The context's clock when last seen running, and when that was (`deps.now()`). */
  let lastClock: { readonly time: number; readonly at: number } | null = null;

  const sleep = (ctx: GateContext, why: string) => {
    lastClock = null;
    note(why);
    ctx.suspend().catch(() => undefined);
  };

  const sleepIfIdle = () => {
    cancelSleep();
    const ctx = deps.context();
    if (ctx === null || ctx.state !== 'running') {
      lastClock = null;
      return;
    }
    unlocked = true;
    const now = deps.now();
    if (lastClock === null || lastClock.time !== ctx.currentTime) {
      lastClock = { time: ctx.currentTime, at: now };
    } else if (now - lastClock.at >= checkMs) {
      busyUntil = 0;
      sleep(ctx, `clock stuck at ${ctx.currentTime.toFixed(2)}s`);
      return;
    }
    const leftMs = (busyUntil - ctx.currentTime) * 1000;
    if (leftMs > 0) {
      cancelSleep = deps.schedule(sleepIfIdle, leftMs);
      return;
    }
    sleep(ctx, 'asleep');
  };
  const stopChecks = deps.every(sleepIfIdle, checkMs);

  const wake = (ctx: GateContext, why: string) => {
    const started = deps.now();
    if (wakingSince !== null && started - wakingSince < checkMs * 4) return;
    wakingSince = started;
    note(`wake (${ctx.state}, ${why})`);
    ctx
      .resume()
      .then(
        () => note(`awake after ${Math.round(deps.now() - started)}ms (${ctx.state})`),
        (error: unknown) => note(`wake failed: ${error instanceof Error ? error.message : String(error)}`),
      )
      .finally(() => {
        wakingSince = null;
        sleepIfIdle();
      });
  };

  return {
    canPlay() {
      const ctx = deps.context();
      if (ctx === null) return true;
      if (ctx.state === 'running') {
        unlocked = true;
        return true;
      }
      // Still locked: a sound started now would only wait for the first tap.
      if (!unlocked) return false;
      // Asleep, or interrupted (iOS, as around speech): wake it. The sound starts once it runs.
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        wake(ctx, 'sound');
        return true;
      }
      note(`can't play: ${ctx.state}`);
      return false;
    },
    played(ms) {
      const ctx = deps.context();
      if (ctx === null) return;
      busyUntil = Math.max(busyUntil, ctx.currentTime + (ms + marginMs) / 1000);
      cancelSleep();
      cancelSleep = deps.schedule(sleepIfIdle, ms + marginMs);
    },
    unlocked() {
      if (deps.context()?.state === 'running') unlocked = true;
      return unlocked;
    },
    gesture() {
      const ctx = deps.context();
      if (!unlocked || ctx === null) return;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') wake(ctx, 'tap');
    },
    stop() {
      cancelSleep();
      stopChecks();
    },
  };
}
