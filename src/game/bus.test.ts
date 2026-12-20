import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from './bus';

describe('event bus', () => {
  it('delivers an event to every listener', () => {
    const bus = createEventBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.on('hit', a);
    bus.on('hit', b);
    bus.emit('hit', { letter: 'A', score: 1 });
    expect(a).toHaveBeenCalledWith({ letter: 'A', score: 1 });
    expect(b).toHaveBeenCalledWith({ letter: 'A', score: 1 });
  });

  it('delivers only the named event', () => {
    const bus = createEventBus();
    const onMiss = vi.fn();
    bus.on('miss', onMiss);
    bus.emit('hit', { letter: 'A', score: 1 });
    expect(onMiss).not.toHaveBeenCalled();
  });

  it('carries events without a payload', () => {
    const bus = createEventBus();
    const onPause = vi.fn();
    bus.on('pause', onPause);
    bus.emit('pause');
    expect(onPause).toHaveBeenCalledOnce();
  });

  it('stops delivering once a listener stops', () => {
    const bus = createEventBus();
    const onHit = vi.fn();
    const stop = bus.on('hit', onHit);
    stop();
    bus.emit('hit', { letter: 'A', score: 1 });
    expect(onHit).not.toHaveBeenCalled();
  });

  it('still reaches every listener when one stops during delivery', () => {
    const bus = createEventBus();
    const second = vi.fn();
    const stopFirst = bus.on('resume', () => stopFirst());
    bus.on('resume', second);
    bus.emit('resume');
    expect(second).toHaveBeenCalledOnce();
  });
});
