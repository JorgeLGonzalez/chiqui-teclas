import { describe, expect, it } from 'vitest';
import { createEventBus } from '../game/bus';
import { connectBusToStore } from './busAdapter';
import { started } from './sessionSlice';
import { createAppStore } from './store';

function setUp() {
  const bus = createEventBus();
  const store = createAppStore({ storage: null });
  const disconnect = connectBusToStore(bus, store.dispatch);
  store.dispatch(started('challenge'));
  return { bus, store, disconnect };
}

describe('bus adapter', () => {
  it('copies a hit’s score', () => {
    const { bus, store } = setUp();
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    expect(store.getState().session.score).toBe(1);
  });

  it('copies a miss’s lives and level, and counts it', () => {
    const { bus, store } = setUp();
    bus.emit('miss', { letter: 'A', lives: 4, level: 1 });
    expect(store.getState().session).toMatchObject({ lives: 4, level: 1, misses: 1 });
  });

  it('counts wrong keys', () => {
    const { bus, store } = setUp();
    bus.emit('wrongKey', { key: 'B' });
    expect(store.getState().session.wrongKeys).toBe(1);
  });

  it('counts calm downs, and nothing for their end', () => {
    const { bus, store } = setUp();
    bus.emit('calmDown');
    bus.emit('calmOver');
    expect(store.getState().session).toMatchObject({ calmDowns: 1, status: 'playing' });
  });

  it('copies the lives a run of hits gave back', () => {
    const { bus, store } = setUp();
    bus.emit('miss', { letter: 'A', lives: 4, level: 1 });
    bus.emit('healed', { lives: 5 });
    expect(store.getState().session.lives).toBe(5);
  });

  it('pauses the session when nobody is playing, with the reason', () => {
    const { bus, store } = setUp();
    bus.emit('miss', { letter: 'A', lives: 4, level: 1 });
    bus.emit('idlePause', { lives: 5 });
    expect(store.getState().session).toMatchObject({ status: 'paused', pauseReason: 'idle', idlePauses: 1, lives: 5 });
  });

  it('copies a level-up, and raises the best level for its mode', () => {
    const { bus, store } = setUp();
    bus.emit('levelUp', { mode: 'challenge', level: 2 });
    expect(store.getState().session.level).toBe(2);
    expect(store.getState().levels).toEqual({ relaxed: 1, challenge: 2 });
  });

  it('ends the game and records the best score', () => {
    const { bus, store } = setUp();
    bus.emit('gameOver', { mode: 'challenge', score: 7 });
    expect(store.getState().session.status).toBe('over');
    expect(store.getState().records.challenge).toBe(7);
  });

  it('leaves targetChanged on the bus', () => {
    const { bus, store } = setUp();
    const before = store.getState();
    bus.emit('targetChanged', { letter: 'A', color: '#ff4a4a', lit: true, help: false });
    expect(store.getState()).toBe(before);
  });

  it('stops forwarding once disconnected', () => {
    const { bus, store, disconnect } = setUp();
    disconnect();
    bus.emit('hit', { letter: 'A', score: 1, towardLevel: 0 });
    expect(store.getState().session.score).toBe(0);
  });
});
