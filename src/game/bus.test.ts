import { describe, expect, it, vi } from 'vitest';
import { createEventBus } from './bus';

describe('event bus', () => {
  it('delivers an event to every listener', () => {
    const bus = createEventBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.on('hit', a);
    bus.on('hit', b);
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    expect(a).toHaveBeenCalledWith({ letter: 'A', score: 1, towardLevel: 0 });
    expect(b).toHaveBeenCalledWith({ letter: 'A', score: 1, towardLevel: 0 });
  });

  it('delivers only the named event', () => {
    const bus = createEventBus();
    const onMiss = vi.fn();
    bus.on('miss', onMiss);
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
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
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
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

  it('tells onAny listeners about every event, by name, after the named listeners', () => {
    const bus = createEventBus();
    const order: string[] = [];
    bus.on('hit', () => order.push('hit listener'));
    bus.onAny((event) => order.push(`any ${event.name} ${JSON.stringify(event.payload)}`));
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    bus.emit('pause');
    expect(order).toEqual(['hit listener', 'any hit {"letter":"A","score":1,"towardLevel":0}', 'any pause undefined']);
  });

  it('stops telling an onAny listener once it stops', () => {
    const bus = createEventBus();
    const any = vi.fn();
    const stop = bus.onAny(any);
    stop();
    bus.emit('resume');
    expect(any).not.toHaveBeenCalled();
  });
});
