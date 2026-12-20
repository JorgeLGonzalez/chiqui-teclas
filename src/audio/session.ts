/**
 * The page's audio session (SPEC: Audio). On an iPad every browser uses
 * Safari's engine, which gives a page's Web Audio the `ambient` session by
 * default, and that session goes quiet in Silent Mode. A page can't tell
 * whether Silent Mode is on, so instead it asks for the `playback` session,
 * which plays the way a video does, whatever the Silent Mode setting.
 *
 * `navigator.audioSession` is Safari only, and isn't in TypeScript's DOM
 * types yet; elsewhere this does nothing.
 */

/**
 * Sets `nav.audioSession.type` to `playback` where the browser has an audio
 * session. Returns whether it did. Call once, when the page starts, before
 * any sound. `nav` is the page's `navigator`; tests pass their own.
 */
export function playThroughSilentMode(nav: object): boolean {
  const session: unknown = 'audioSession' in nav ? nav.audioSession : undefined;
  if (typeof session !== 'object' || session === null) return false;
  try {
    return Reflect.set(session, 'type', 'playback');
  } catch (error) {
    console.warn('Chiqui Teclas: could not set the audio session.', error);
    return false;
  }
}
