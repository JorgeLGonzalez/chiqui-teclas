import { describe, expect, it } from 'vitest';
import { createEventBus, type AnyBusEvent } from '../game/bus';
import { connectBusToStore } from '../state/busAdapter';
import {
  fixedLetterSetChosen,
  keyboardHintChanged,
  letterCaseChanged,
  modeChanged,
  soundChanged,
} from '../state/settingsSlice';
import { createAppStore } from '../state/store';
import { createGameControl } from './gameControl';

function setUp() {
  const bus = createEventBus();
  const store = createAppStore({ storage: null });
  connectBusToStore(bus, store.dispatch);
  const events: AnyBusEvent[] = [];
  bus.onAny((event) => events.push(event));
  const control = createGameControl(store, bus, { seed: 42, speed: 3 });
  const status = () => store.getState().session.status;
  return { bus, store, events, control, status };
}

describe('game control', () => {
  it('starts a game with the saved settings and the run’s seed and speed', () => {
    const { store, events, control, status } = setUp();
    store.dispatch(modeChanged('challenge'));
    store.dispatch(fixedLetterSetChosen('vowels'));
    store.dispatch(letterCaseChanged('lower'));
    store.dispatch(keyboardHintChanged(false));
    store.dispatch(soundChanged(false));
    control.start();
    expect(status()).toBe('playing');
    expect(store.getState().session).toMatchObject({ mode: 'challenge', lives: 5 });
    expect(events).toEqual([
      {
        name: 'start',
        payload: {
          mode: 'challenge',
          letters: ['A', 'E', 'I', 'O', 'U'],
          letterCase: 'lower',
          keyboardHint: false,
          sound: false,
          seed: 42,
          speed: 3,
        },
      },
    ]);
  });

  it('starts only from Title or after game over', () => {
    const { bus, events, control, status } = setUp();
    control.start();
    control.start();
    expect(events.filter((e) => e.name === 'start')).toHaveLength(1);
    control.pause();
    control.start();
    expect(status()).toBe('paused');
    control.resume();
    bus.emit('gameOver', { mode: 'relaxed', score: 3 });
    expect(status()).toBe('over');
    control.start();
    expect(status()).toBe('playing');
    expect(events.filter((e) => e.name === 'start')).toHaveLength(2);
  });

  it('pauses only while playing and resumes only while paused', () => {
    const { events, control, status } = setUp();
    control.pause();
    control.resume();
    expect(events).toEqual([]);
    control.start();
    control.resume();
    control.pause();
    control.pause();
    expect(status()).toBe('paused');
    control.resume();
    expect(status()).toBe('playing');
    expect(events.map((e) => e.name)).toEqual(['start', 'pause', 'resume']);
  });

  it('quits a paused or finished game back to Title, and tells the scene', () => {
    const { bus, events, control, status } = setUp();
    control.start();
    control.quit();
    expect(status()).toBe('playing');
    control.pause();
    control.quit();
    expect(status()).toBe('idle');
    control.start();
    bus.emit('gameOver', { mode: 'relaxed', score: 1 });
    control.quit();
    expect(status()).toBe('idle');
    expect(events.filter((e) => e.name === 'quit')).toHaveLength(2);
  });

  it('starts the next game in the mode saved by then', () => {
    const { store, control } = setUp();
    store.dispatch(modeChanged('challenge'));
    control.start();
    control.pause();
    store.dispatch(modeChanged('relaxed'));
    control.quit();
    control.start();
    expect(store.getState().session).toMatchObject({ mode: 'relaxed', lives: null });
  });
});
