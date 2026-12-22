import { describe, expect, it } from 'vitest';
import { createEventBus } from '../game/bus';
import { createEventLog } from './eventLog';
import { createLongFrameLog, type FrameSource } from './longFrames';

function setup() {
  const bus = createEventBus();
  const log = createEventLog(bus, { kept: 100, write: () => undefined });
  const lines: string[] = [];
  let next: ((time: number) => void) | null = null;
  const state = { hidden: false, held: false };
  const frames: FrameSource = {
    request(callback) {
      next = callback;
      return 1;
    },
    cancel() {
      next = null;
    },
    hidden: () => state.hidden,
  };
  const longFrames = createLongFrameLog({
    log,
    frames,
    clockHeld: () => state.held,
    thresholdMs: 100,
    kept: 2,
    write: (line) => lines.push(line),
  });
  const frame = (time: number) => {
    const run = next;
    if (run === null) throw new Error('No frame was asked for');
    run(time);
  };
  return { bus, lines, frame, longFrames, state };
}

describe('createLongFrameLog', () => {
  it('logs a frame over the threshold with the bus events since the frame before', () => {
    const { bus, lines, frame, longFrames } = setup();
    frame(0);
    bus.emit('wrongKey', { key: 'A' });
    frame(16);
    bus.emit('hit', { letter: 'B', score: 1, towardLevel: 0 });
    bus.emit('speak', { text: 'be', language: 'es', voice: 'Paulina', voiceLang: 'es-MX' });
    frame(656);
    frame(672);
    expect(longFrames.latest().map((f) => [f.ms, f.events.map((e) => e.name)])).toEqual([[640, ['hit', 'speak']]]);
    expect(lines).toEqual([
      '[chiqui] {"longFrame":{"ms":640,"events":[{"seq":2,"name":"hit"},{"seq":3,"name":"speak"}]}}',
    ]);
  });

  it('skips frames while the clock is held or the page is hidden', () => {
    const { frame, longFrames, state } = setup();
    frame(0);
    state.held = true;
    frame(1000);
    state.held = false;
    state.hidden = true;
    frame(2000);
    expect(longFrames.latest()).toEqual([]);
  });

  it('skips long frames that follow a long frame, as a page drawing few frames has', () => {
    const { frame, longFrames } = setup();
    for (const time of [0, 1000, 2000, 3000, 3016, 3600]) frame(time);
    expect(longFrames.latest().map((f) => f.ms)).toEqual([1000, 584]);
  });

  it('keeps only the latest ones, and stops', () => {
    const { frame, longFrames } = setup();
    for (const time of [0, 200, 216, 500, 516, 900]) frame(time);
    expect(longFrames.latest().map((f) => f.ms)).toEqual([284, 384]);
    longFrames.stop();
    expect(() => frame(2000)).toThrow();
  });
});
