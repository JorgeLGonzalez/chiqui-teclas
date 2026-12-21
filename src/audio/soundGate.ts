/**
 * Decides whether a sound effect may play now, and, in the `idle` mode of
 * `?sfx=` (the default; SPEC: Audio, Sound effects; Debug, Audio switches),
 * puts the Web Audio context to sleep between sound effects.
 *
 * Why: on the owner's iPad, while the game's Web Audio context is running,
 * every utterance of the voice ends with the page frozen for about 0.8 s, and
 * the next utterance often doesn't start (issue #52). With no Web Audio, none
 * of that happens. With the context suspended between sound effects, the
 * iPad neither freezes nor drops utterances, so that is the default.
 *
 * No Phaser here: the scene asks the gate, and `createGame` makes it.
 */

/** The part of an AudioContext the gate uses. */
export interface GateContext {
  readonly state: string;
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
    stop() {},
  };
}

/**
 * The `idle` gate: once a gesture has unlocked the context, it is suspended
 * whenever no sound effect is playing, `marginMs` after the last one ends,
 * and woken for the next. `checkMs` also suspends a context a gesture woke
 * with no sound to play.
 */
export function sleepingGate(deps: GateDeps, marginMs: number, checkMs: number): SoundGate {
  let unlocked = false;
  let busyUntil = 0;
  let cancelSleep: () => void = () => undefined;

  const sleepIfIdle = () => {
    const ctx = deps.context();
    if (ctx === null || ctx.state !== 'running') return;
    unlocked = true;
    if (deps.now() < busyUntil) return;
    ctx.suspend().catch(() => undefined);
  };
  const stopChecks = deps.every(sleepIfIdle, checkMs);

  return {
    canPlay() {
      const ctx = deps.context();
      if (ctx === null) return true;
      if (ctx.state === 'running') {
        unlocked = true;
        return true;
      }
      // Still locked: a sound started now would only wait for the first tap.
      if (!unlocked || ctx.state !== 'suspended') return false;
      // Asleep: wake it. The sound starts as soon as it runs, a few ms late.
      ctx.resume().catch(() => undefined);
      return true;
    },
    played(ms) {
      busyUntil = Math.max(busyUntil, deps.now() + ms + marginMs);
      cancelSleep();
      cancelSleep = deps.schedule(sleepIfIdle, busyUntil - deps.now());
    },
    unlocked() {
      if (deps.context()?.state === 'running') unlocked = true;
      return unlocked;
    },
    stop() {
      cancelSleep();
      stopChecks();
    },
  };
}
