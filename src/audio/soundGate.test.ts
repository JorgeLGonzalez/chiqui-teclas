import { describe, expect, it } from 'vitest';
import { runningGate, sleepingGate, type GateContext } from './soundGate';

/** A context whose clock runs only while it runs. `resume()` waits `wakeMs` of fake time (or forever, with null). */
class FakeContext implements GateContext {
  #state = 'suspended';
  #playedMs = 0;
  #since = 0;
  calls: string[] = [];
  wakeMs: number | null = 0;
  /** Its clock stands still while it says it runs, as seen on the iPad. */
  frozen = false;
  constructor(private readonly time: ReturnType<typeof fakeTime>) {}
  get state() {
    return this.#state;
  }
  set state(next: string) {
    if (this.#state === 'running') this.#playedMs += this.time.now() - this.#since;
    this.#since = this.time.now();
    this.#state = next;
  }
  get currentTime() {
    const runningMs = this.#state === 'running' && !this.frozen ? this.time.now() - this.#since : 0;
    return (this.#playedMs + runningMs) / 1000;
  }
  resume() {
    this.calls.push('resume');
    const { wakeMs } = this;
    if (wakeMs === null) return new Promise<void>(() => undefined);
    if (wakeMs === 0) {
      this.state = 'running';
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.time.schedule(() => {
        this.state = 'running';
        resolve();
      }, wakeMs);
    });
  }
  suspend() {
    this.calls.push('suspend');
    this.state = 'suspended';
    return Promise.resolve();
  }
}

/** Lets settled promises run their callbacks. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function fakeTime() {
  let now = 0;
  let timers: { at: number; run: () => void; every?: number }[] = [];
  return {
    now: () => now,
    schedule(run: () => void, ms: number) {
      const timer = { at: now + ms, run };
      timers.push(timer);
      return () => {
        timers = timers.filter((t) => t !== timer);
      };
    },
    every(run: () => void, ms: number) {
      const timer = { at: now + ms, run, every: ms };
      timers.push(timer);
      return () => {
        timers = timers.filter((t) => t !== timer);
      };
    },
    tick(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        now = due.at;
        if (due.every === undefined) timers = timers.filter((t) => t !== due);
        else due.at += due.every;
        due.run();
      }
      now = end;
    },
  };
}

describe('runningGate', () => {
  it('lets a sound play once the context runs, or with no context', () => {
    const ctx = new FakeContext(fakeTime());
    expect(runningGate(() => ctx).canPlay()).toBe(false);
    ctx.state = 'running';
    expect(runningGate(() => ctx).canPlay()).toBe(true);
    expect(runningGate(() => null).canPlay()).toBe(true);
  });
});

describe('sleepingGate', () => {
  const setup = () => {
    const time = fakeTime();
    const ctx = new FakeContext(time);
    const notes: string[] = [];
    const gate = sleepingGate({ context: () => ctx, ...time, note: (text) => notes.push(text) }, 100, 500);
    return { ctx, time, gate, notes };
  };

  it('says no while the context is still locked, and never wakes it then', () => {
    const { ctx, gate } = setup();
    expect(gate.canPlay()).toBe(false);
    expect(ctx.calls).toEqual([]);
  });

  it('sleeps after each sound ends, and wakes for the next', () => {
    const { ctx, time, gate } = setup();
    ctx.state = 'running'; // A gesture unlocked it.
    expect(gate.canPlay()).toBe(true);
    gate.played(120);
    time.tick(219);
    expect(ctx.state).toBe('running');
    time.tick(1);
    expect(ctx.state).toBe('suspended');
    expect(gate.canPlay()).toBe(true);
    expect(ctx.calls).toEqual(['suspend', 'resume']);
  });

  it('stays awake while sounds overlap', () => {
    const { ctx, time, gate } = setup();
    ctx.state = 'running';
    gate.canPlay();
    gate.played(1000);
    time.tick(400);
    gate.canPlay();
    gate.played(120);
    time.tick(650);
    expect(ctx.state).toBe('running');
    time.tick(50);
    expect(ctx.state).toBe('suspended');
  });

  it('puts a context a gesture woke back to sleep when there is nothing to play', () => {
    const { ctx, time } = setup();
    ctx.state = 'running';
    time.tick(500);
    expect(ctx.state).toBe('suspended');
  });

  it('counts as unlocked once it has seen the context run, asleep or not', () => {
    const { ctx, time, gate } = setup();
    expect(gate.unlocked()).toBe(false);
    ctx.state = 'running';
    time.tick(500);
    expect(ctx.state).toBe('suspended');
    expect(gate.unlocked()).toBe(true);
  });

  it('counts a sound from when the context wakes, however long waking takes', async () => {
    const { ctx, time, gate, notes } = setup();
    ctx.state = 'running';
    time.tick(500); // Asleep, with nothing to play.
    ctx.wakeMs = 600; // Longer than the pop and the margin, and than a check.
    expect(gate.canPlay()).toBe(true);
    gate.played(120);
    time.tick(600);
    await settle();
    expect(ctx.state).toBe('running');
    time.tick(219);
    expect(ctx.state).toBe('running');
    time.tick(1);
    expect(ctx.state).toBe('suspended');
    expect(notes).toEqual(['asleep', 'wake (suspended, sound)', 'awake after 600ms (running)', 'asleep']);
  });

  it('wakes an interrupted context for a sound', () => {
    const { ctx, gate } = setup();
    ctx.state = 'running';
    gate.canPlay();
    ctx.state = 'interrupted';
    expect(gate.canPlay()).toBe(true);
    expect(ctx.calls).toEqual(['resume']);
  });

  it('asks to wake only once while a wake is pending, and again if it never settles', () => {
    const { ctx, time, gate } = setup();
    ctx.state = 'running';
    gate.canPlay();
    ctx.state = 'suspended';
    ctx.wakeMs = null;
    gate.canPlay();
    gate.canPlay();
    expect(ctx.calls).toEqual(['resume']);
    time.tick(2000);
    gate.canPlay();
    expect(ctx.calls).toEqual(['resume', 'resume']);
  });

  it('wakes a sleeping context on a gesture once unlocked, and the sound then waits for that wake', () => {
    const { ctx, time, gate } = setup();
    gate.gesture();
    expect(ctx.calls).toEqual([]); // Locked: the unlocker's job, not the gate's.
    ctx.state = 'running';
    time.tick(500);
    ctx.wakeMs = 300;
    gate.gesture();
    expect(gate.canPlay()).toBe(true);
    expect(ctx.calls).toEqual(['suspend', 'resume']);
  });

  it('puts to sleep a context whose clock stands still while it says it runs', () => {
    const { ctx, time, gate, notes } = setup();
    ctx.state = 'running';
    gate.canPlay();
    gate.played(120);
    ctx.frozen = true;
    // First seen standing still at 220 ms, when the pop would have ended.
    time.tick(719);
    expect(ctx.state).toBe('running');
    time.tick(1);
    expect(ctx.state).toBe('suspended');
    expect(notes).toEqual(['clock stuck at 0.00s']);
    // The next sound wakes it, and it sleeps as usual once its clock runs.
    ctx.frozen = false;
    expect(gate.canPlay()).toBe(true);
    gate.played(120);
    time.tick(220);
    expect(ctx.state).toBe('suspended');
    expect(notes.at(-1)).toBe('asleep');
  });

  it('says no for a closed context', () => {
    const { ctx, gate, notes } = setup();
    ctx.state = 'running';
    gate.canPlay();
    ctx.state = 'closed';
    expect(gate.canPlay()).toBe(false);
    expect(notes).toEqual(["can't play: closed"]);
  });

  it('stops its timers', () => {
    const { ctx, time, gate } = setup();
    gate.stop();
    ctx.state = 'running';
    time.tick(5000);
    expect(ctx.state).toBe('running');
  });

  it('lets audio with no context play', () => {
    const time = fakeTime();
    expect(sleepingGate({ context: () => null, ...time }, 100, 500).canPlay()).toBe(true);
  });
});
