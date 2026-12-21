/**
 * Turns on the debug hook, the event log and the on-screen log for the page (`?debug=1`). Called
 * once from `main.tsx`, before the first game, so the log misses nothing.
 */
import type { EventBus } from '../game/bus';
import type { Letter } from '../logic/letters';
import type { RootState } from '../state/store';
import { createDebugHook } from './hook';
import { sceneLink } from './sceneLink';
import { createScreenLog } from './screenLog';

export function installDebugHook(bus: EventBus, store: { getState(): RootState }): void {
  // The on-screen log, for an iPad with no console to read. Not under
  // automation, which reads the console, and whose tests find text on the page.
  const screenLog = navigator.webdriver ? null : createScreenLog(document, () => performance.now());
  window.__chiqui = createDebugHook({
    bus,
    store,
    link: sceneLink,
    write: (line) => {
      console.log(line);
      screenLog?.add(line);
    },
    tapKey,
    frames: {
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (id) => window.cancelAnimationFrame(id),
      hidden: () => document.visibilityState === 'hidden',
    },
  });
  console.log('Chiqui Teclas: debug hook on; see window.__chiqui');
}

let nextPointerId = 100;

/** Taps a key of the tap keyboard as a finger would: a touch pointer goes down on it, then up. */
function tapKey(letter: Letter): boolean {
  const key = document.querySelector<HTMLElement>(`.keyboard-hint[data-tap] [data-key="${letter}"]`);
  if (key === null) return false;
  const { left, top, width, height } = key.getBoundingClientRect();
  const pointer = {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerType: 'touch',
    pointerId: nextPointerId++,
    isPrimary: true,
    button: 0,
    clientX: left + width / 2,
    clientY: top + height / 2,
  };
  key.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  key.dispatchEvent(new PointerEvent('pointerup', { ...pointer, buttons: 0 }));
  return true;
}
