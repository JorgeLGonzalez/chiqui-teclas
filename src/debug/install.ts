/**
 * Turns on the debug hook and event log for the page (`?debug=1`). Called
 * once from `main.tsx`, before the first game, so the log misses nothing.
 */
import type { EventBus } from '../game/bus';
import type { RootState } from '../state/store';
import { createDebugHook } from './hook';
import { sceneLink } from './sceneLink';

export function installDebugHook(bus: EventBus, store: { getState(): RootState }): void {
  window.__chiqui = createDebugHook({
    bus,
    store,
    link: sceneLink,
    write: (line) => console.log(line),
  });
  console.log('Chiqui Teclas: debug hook on; see window.__chiqui');
}
