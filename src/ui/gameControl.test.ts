import { describe, expect, it } from 'vitest';
import { createEventBus, type AnyBusEvent } from '../game/bus';
import { connectBusToStore } from '../state/busAdapter';
import {
  fixedLetterSetChosen,
  keyboardHintChanged,
  letterCaseChanged,
  modeChanged,
  soundChanged,
  tapModeChanged,
} from '../state/settingsSlice';
import { letterKeyPressed, pointerChanged } from '../state/deviceSlice';
import { levelsReset } from '../state/levelsSlice';
import { backToTitle, gameOver, leveledUp } from '../state/sessionSlice';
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
    store.dispatch(keyboardHintChanged('off'));
    store.dispatch(soundChanged(false));
    control.start();
    expect(status()).toBe('playing');
    expect(store.getState().session).toMatchObject({ mode: 'challenge', lives: 5, tapMode: false });
    expect(events).toEqual([
      {
        name: 'start',
        payload: {
          mode: 'challenge',
          startLevel: 1,
          letters: ['A', 'E', 'I', 'O', 'U'],
          letterCase: 'lower',
          keyboard: 'none',
          hintFades: true,
          sound: false,
          seed: 42,
          speed: 3,
        },
      },
    ]);
  });

  it('starts each game one level below the best in its mode, and at 1 after a reset', () => {
    const { store, events, control } = setUp();
    store.dispatch(modeChanged('challenge'));
    control.start();
    store.dispatch(leveledUp({ mode: 'challenge', level: 2 }));
    store.dispatch(leveledUp({ mode: 'challenge', level: 3 }));
    store.dispatch(gameOver({ mode: 'challenge', score: 100 }));
    control.start();
    expect(store.getState().session).toMatchObject({ status: 'playing', mode: 'challenge', level: 2 });
    const starts = events.flatMap((e) => (e.name === 'start' ? [e.payload.startLevel] : []));
    expect(starts).toEqual([1, 2]);

    store.dispatch(backToTitle());
    store.dispatch(levelsReset());
    control.start();
    expect(store.getState().session.level).toBe(1);
  });

  it('starts in tap mode on a touch screen, with the tap keyboard even when the hint is off', () => {
    const { store, events, control } = setUp();
    store.dispatch(pointerChanged({ coarse: true }));
    store.dispatch(keyboardHintChanged('off'));
    control.start();
    expect(store.getState().session.tapMode).toBe(true);
    expect(events[0]).toMatchObject({ name: 'start', payload: { keyboard: 'tap' } });
  });

  it('keeps a game’s tap mode to the end, and decides it again for the next game', () => {
    const { bus, store, events, control } = setUp();
    store.dispatch(pointerChanged({ coarse: true }));
    control.start();
    store.dispatch(letterKeyPressed());
    expect(store.getState().session.tapMode).toBe(true);
    bus.emit('gameOver', { mode: 'relaxed', score: 0 });
    control.start();
    expect(store.getState().session.tapMode).toBe(false);
    expect(events.filter((e) => e.name === 'start').map((e) => e.payload)).toMatchObject([
      { keyboard: 'tap' },
      { keyboard: 'hint' },
    ]);
  });

  it('follows tap mode On and Off whatever the device', () => {
    const { store, events, control } = setUp();
    store.dispatch(tapModeChanged('on'));
    control.start();
    control.pause();
    control.quit();
    store.dispatch(pointerChanged({ coarse: true }));
    store.dispatch(tapModeChanged('off'));
    control.start();
    expect(events.filter((e) => e.name === 'start').map((e) => e.payload)).toMatchObject([
      { keyboard: 'tap' },
      { keyboard: 'hint' },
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

  it('resumes a game that paused itself because nobody was playing; Esc then does nothing more', () => {
    const { bus, events, control, store } = setUp();
    control.start();
    bus.emit('idlePause', { lives: null });
    control.pause();
    expect(store.getState().session).toMatchObject({ status: 'paused', pauseReason: 'idle' });
    control.resume();
    expect(store.getState().session).toMatchObject({ status: 'playing', pauseReason: null });
    expect(events.map((e) => e.name)).toEqual(['start', 'idlePause', 'resume']);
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
