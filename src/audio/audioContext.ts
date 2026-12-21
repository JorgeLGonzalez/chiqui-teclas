/**
 * The page's one Web Audio context, shared by the sound effects (Phaser is
 * given it) and the recorded voice (SPEC: Audio). One context means iOS never
 * switches the page's audio between two players. Made the first time it is
 * asked for; null where the browser has no Web Audio.
 */
let shared: AudioContext | null | undefined;

export function sharedAudioContext(): AudioContext | null {
  if (shared === undefined) shared = typeof AudioContext === 'undefined' ? null : new AudioContext();
  return shared;
}
