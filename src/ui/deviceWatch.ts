/**
 * Fills in the `device` slice from the browser, for tap mode's Automatic
 * setting (SPEC: Input, Tap mode): whether the main pointer is a finger,
 * `(pointer: coarse)`, now and whenever it changes, and the first physical
 * letter key pressed on the page.
 *
 * A key typed into a text field doesn't count: on an iPad with no keyboard,
 * the parent typing a name in Setup uses the iPad's on-screen keyboard, which
 * sends key presses too.
 */
import { normalizeKey } from '../logic/input';
import { letterKeyPressed, pointerChanged, type DeviceState } from '../state/deviceSlice';

/** The media query for a finger as the main pointer. */
export const COARSE_POINTER = '(pointer: coarse)';

export interface DeviceWatchDeps {
  readonly store: {
    getState(): { readonly device: DeviceState };
    dispatch(action: ReturnType<typeof pointerChanged> | ReturnType<typeof letterKeyPressed>): unknown;
  };
  /** Where key presses are heard: the window. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  /** `window.matchMedia`. */
  readonly matchMedia: (query: string) => Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'>;
}

/** Whether a key press came from typing into a text field. */
function inTextField(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** Starts watching. Returns a function that stops. */
export function watchDevice({ store, keys, matchMedia }: DeviceWatchDeps): () => void {
  const query = matchMedia(COARSE_POINTER);
  const onPointerChange = () => store.dispatch(pointerChanged({ coarse: query.matches }));
  onPointerChange();
  query.addEventListener('change', onPointerChange);

  const onKeyDown = (event: Event) => {
    if (store.getState().device.letterKeyPressed) return;
    const press = event as KeyboardEvent;
    if (normalizeKey(press).kind === 'letter' && !inTextField(press.target)) {
      store.dispatch(letterKeyPressed());
    }
  };
  // In the capture phase, so the store knows before the screens and the scene handle the key.
  keys.addEventListener('keydown', onKeyDown, { capture: true });

  return () => {
    query.removeEventListener('change', onPointerChange);
    keys.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
