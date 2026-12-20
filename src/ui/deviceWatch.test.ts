import { describe, expect, it } from 'vitest';
import { selectTapMode } from '../state/deviceSlice';
import { createAppStore } from '../state/store';
import { COARSE_POINTER, watchDevice } from './deviceWatch';

/** A media query whose answer the test sets. */
function fakeQuery(matches: boolean) {
  const target = new EventTarget();
  const query = {
    matches,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    set(value: boolean) {
      query.matches = value;
      target.dispatchEvent(new Event('change'));
    },
  };
  return query;
}

/** A key press as the window would hear it, in Node: only the fields `normalizeKey` reads. */
function keyDown(key: string, extra: Record<string, unknown> = {}): Event {
  return Object.assign(new Event('keydown'), { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });
}

function setUp(coarse: boolean) {
  const store = createAppStore({ storage: null });
  const query = fakeQuery(coarse);
  const asked: string[] = [];
  const keys = new EventTarget();
  const stop = watchDevice({
    store,
    keys,
    matchMedia: (q) => {
      asked.push(q);
      return query;
    },
  });
  return { store, query, keys, stop, asked };
}

describe('watchDevice', () => {
  it('reads the pointer when it starts, and follows it', () => {
    const { store, query, asked } = setUp(true);
    expect(asked).toEqual([COARSE_POINTER]);
    expect(store.getState().device.coarsePointer).toBe(true);
    expect(selectTapMode(store.getState())).toBe(true);
    query.set(false);
    expect(store.getState().device.coarsePointer).toBe(false);
  });

  it('turns Automatic tap mode off at the first letter key', () => {
    const { store, keys } = setUp(true);
    keys.dispatchEvent(keyDown(' '));
    keys.dispatchEvent(keyDown('Shift'));
    keys.dispatchEvent(keyDown('a', { metaKey: true }));
    expect(selectTapMode(store.getState())).toBe(true);
    keys.dispatchEvent(keyDown('a'));
    expect(store.getState().device.letterKeyPressed).toBe(true);
    expect(selectTapMode(store.getState())).toBe(false);
  });

  it('stops watching when stopped', () => {
    const { store, query, keys, stop } = setUp(true);
    stop();
    query.set(false);
    keys.dispatchEvent(keyDown('a'));
    expect(store.getState().device).toEqual({ coarsePointer: true, letterKeyPressed: false });
  });
});
