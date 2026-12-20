/**
 * Waits for the bundled Andika font (SPEC: Stack, Font), so the title and the
 * play scene draw their first text in it. Phaser draws a text object once,
 * with whatever font is ready, so it must be loaded before the scene runs.
 *
 * Resolves after both weights load, or after `timeoutMs` if they're slow or
 * fail; the fallback fonts in the stack are used then. It never rejects.
 */
export function loadFonts(timeoutMs: number): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  const loaded = Promise.all([document.fonts.load('400 1em Andika'), document.fonts.load('700 1em Andika')]).then(
    () => undefined,
    (error: unknown) => {
      console.warn('Chiqui Teclas: the Andika font did not load; using a fallback.', error);
    },
  );
  const timedOut = new Promise<void>((resolve) => {
    setTimeout(resolve, timeoutMs);
  });
  return Promise.race([loaded, timedOut]);
}
