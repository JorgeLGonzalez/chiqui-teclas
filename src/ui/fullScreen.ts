/**
 * Kid mode's full screen (SPEC: Kid mode). Going full screen also locks the
 * keyboard where the browser can (Chromium's Keyboard Lock API), so Esc and
 * other system keys reach the game instead of leaving full screen; holding
 * Esc down still leaves it, which is how a parent gets out.
 *
 * The page's `document` and `navigator` are passed in, so tests can use fakes.
 */

/** Chromium's Keyboard Lock API, which TypeScript's DOM types don't include yet. */
interface KeyboardLock {
  lock(keyCodes?: string[]): Promise<void>;
  unlock(): void;
}

declare global {
  interface Navigator {
    /** Chromium only. */
    readonly keyboard?: KeyboardLock;
  }
}

/** The parts of `document` full screen needs. */
export interface FullScreenDocument {
  readonly fullscreenEnabled: boolean;
  readonly fullscreenElement: Element | null;
  readonly documentElement: { requestFullscreen(): Promise<void> };
  exitFullscreen(): Promise<void>;
}

/** The part of `navigator` the keyboard lock needs; `keyboard` is missing outside Chromium. */
export interface FullScreenNavigator {
  readonly keyboard?: Partial<KeyboardLock>;
}

/** Whether this browser can put the page in full screen (iPhone Safari can't). */
export function canGoFullScreen(doc: FullScreenDocument): boolean {
  return doc.fullscreenEnabled && typeof doc.documentElement.requestFullscreen === 'function';
}

export function isFullScreen(doc: FullScreenDocument): boolean {
  return doc.fullscreenElement !== null;
}

/**
 * Puts the whole page in full screen, then locks every key it can. Call it
 * from a click: browsers allow full screen only from a user gesture. A
 * refused request or lock leaves the page as it was, and a missing lock
 * (Safari, Firefox) is fine: Esc then leaves full screen at once.
 */
export async function enterFullScreen(doc: FullScreenDocument, nav: FullScreenNavigator): Promise<void> {
  try {
    await doc.documentElement.requestFullscreen();
  } catch (error) {
    console.warn('Chiqui Teclas: full screen was refused', error);
    return;
  }
  const lock = nav.keyboard?.lock;
  if (typeof lock !== 'function') return;
  try {
    // No key list: every key the browser lets a page take, Esc included.
    await lock.call(nav.keyboard);
  } catch (error) {
    console.warn('Chiqui Teclas: the keyboard lock was refused', error);
  }
}

/** Leaves full screen and releases the keyboard lock. */
export async function exitFullScreen(doc: FullScreenDocument, nav: FullScreenNavigator): Promise<void> {
  releaseKeyboard(nav);
  if (!isFullScreen(doc)) return;
  try {
    await doc.exitFullscreen();
  } catch (error) {
    console.warn('Chiqui Teclas: leaving full screen failed', error);
  }
}

/**
 * Releases the keyboard lock. Chromium stops applying it outside full
 * screen anyway, but a lock left behind would come back on the next full
 * screen, even one a video asked for.
 */
export function releaseKeyboard(nav: FullScreenNavigator): void {
  const unlock = nav.keyboard?.unlock;
  if (typeof unlock === 'function') unlock.call(nav.keyboard);
}
