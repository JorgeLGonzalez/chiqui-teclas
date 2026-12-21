import { describe, expect, it } from 'vitest';
import { runningGate, sleepingGate, type GateContext } from './soundGate';

class FakeContext implements GateContext {
  state = 'suspended';
  calls: string[] = [];
  resume() {
    this.calls.push('resume');
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.calls.push('suspend');
    this.state = 'suspended';
    return Promise.resolve();
  }
}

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
    const ctx = new FakeContext();
    expect(runningGate(() => ctx).canPlay()).toBe(false);
    ctx.state = 'running';
    expect(runningGate(() => ctx).canPlay()).toBe(true);
    expect(runningGate(() => null).canPlay()).toBe(true);
  });
});

describe('sleepingGate', () => {
  const setup = () => {
    const ctx = new FakeContext();
    const time = fakeTime();
    const gate = sleepingGate({ context: () => ctx, ...time }, 100, 500);
    return { ctx, time, gate };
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
