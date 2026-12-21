import { AUTO, Core, Game, Scale, Sound } from 'phaser';
import { runningGate, sleepingGate } from '../audio/soundGate.ts';
import { sharedAudioContext } from '../audio/audioContext.ts';
import { audioUnlock, webAudioUnlocker } from '../audio/unlock.ts';
import { LOOK, SOUND_GATE } from '../config.ts';
import type { SfxMode } from '../logic/runParams.ts';
import { sceneLink } from '../debug/sceneLink.ts';
import type { EventBus } from './bus.ts';
import { PlayScene } from './scenes/PlayScene.ts';

export interface MountedGame {
  readonly game: Game;
  /** Stops the scene at once, then destroys the game. */
  dispose(): void;
}

/** The canvas size that fills `parent` at the device's pixel ratio. */
function deviceSize(parent: HTMLElement) {
  const ratio = window.devicePixelRatio || 1;
  const { width, height } = parent.getBoundingClientRect();
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    zoom: 1 / ratio,
  };
}

/**
 * Makes the game in `parent`, filling it at any size or shape (SPEC:
 * Mechanics, Screen size).
 *
 * Phaser's resize scale mode draws the canvas at one pixel per CSS pixel,
 * which a Retina screen or an iPad then blurs. So the canvas is sized here
 * instead, in device pixels, and shown at the parent's CSS size (a zoom of one
 * over the pixel ratio): the scene draws everything, text included, at the
 * device's pixel ratio. It is resized whenever the parent or the pixel ratio
 * changes; the scene lays everything out again from fractions of the screen.
 *
 * `sfx` (`?sfx=`, SPEC: Debug, Audio switches) is how sound effects play:
 * through Web Audio always awake (`webaudio`, the default), Web Audio asleep
 * between effects (`idle`), audio elements (`html5`), or not at all (`off`).
 * Web Audio is the page's shared context, which the recorded voice plays
 * through too.
 */
/** Phaser's audio for a sound mode: none, audio elements, or the page's shared Web Audio context. */
function audioConfig(sfx: SfxMode) {
  if (sfx === 'off') return { noAudio: true };
  if (sfx === 'html5') return { disableWebAudio: true };
  const context = sharedAudioContext();
  return context === null ? {} : { context };
}

export function createGame(
  parent: HTMLElement,
  bus: EventBus,
  { sfx = 'webaudio' }: { sfx?: SfxMode } = {},
): MountedGame {
  const context = (): AudioContext | null =>
    game.sound instanceof Sound.WebAudioSoundManager ? game.sound.context : null;
  const gate =
    sfx === 'idle'
      ? sleepingGate(
          {
            context,
            now: () => performance.now(),
            schedule: (run, ms) => {
              const id = window.setTimeout(run, ms);
              return () => window.clearTimeout(id);
            },
            every: (run, ms) => {
              const id = window.setInterval(run, ms);
              return () => window.clearInterval(id);
            },
            note: (note) => bus.emit('audio', { note }),
          },
          SOUND_GATE.idleMarginMs,
          SOUND_GATE.idleCheckMs,
        )
      : runningGate(context);
  const scene = new PlayScene(bus, sceneLink, gate);
  const initial = deviceSize(parent);
  const game = new Game({
    type: AUTO,
    parent,
    backgroundColor: LOOK.sky,
    scale: { mode: Scale.NONE, width: initial.width, height: initial.height, zoom: initial.zoom },
    scene: [scene],
    audio: audioConfig(sfx),
  });

  // The first key press, click or tap lets the sound effects play (SPEC: Audio).
  // Done once the context has run. In `idle` every later gesture also lets the
  // gate wake a sleeping context, inside the gesture, as iOS may require.
  const unlockWebAudio = webAudioUnlocker(context);
  const stopUnlock = audioUnlock.add(() => gate.unlocked() || unlockWebAudio());
  const stopGestures =
    sfx === 'idle'
      ? audioUnlock.add(() => {
          gate.gesture();
          return false;
        })
      : () => undefined;

  let disposed = false;
  const fit = () => {
    if (disposed) return;
    const size = deviceSize(parent);
    const { scale } = game;
    if (scale.width === size.width && scale.height === size.height && scale.zoom === size.zoom) return;
    scale.resize(size.width, size.height);
    // Also sets the canvas's CSS size to the new size times the zoom.
    scale.setZoom(size.zoom);
  };

  // Watches the parent's size, and the pixel ratio (a window moved to
  // another screen). Both only once Phaser has made its canvas.
  const resizes = new ResizeObserver(fit);
  let ratioQuery: MediaQueryList | null = null;
  const onRatioChange = () => {
    watchRatio();
    fit();
  };
  const watchRatio = () => {
    ratioQuery?.removeEventListener('change', onRatioChange);
    ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    ratioQuery.addEventListener('change', onRatioChange);
  };
  game.events.once(Core.Events.READY, () => {
    if (disposed) return;
    // Phaser resumes a suspended context on every frame while the game has
    // focus, to recover from iOS interruptions. In `idle` the gate suspends
    // it on purpose and wakes it for each sound effect, so that is turned off
    // (its `onFocus` is protected in Phaser's types, hence `Reflect`).
    if (sfx === 'idle' && game.sound instanceof Sound.WebAudioSoundManager) {
      Reflect.set(game.sound, 'onFocus', () => undefined);
    }
    resizes.observe(parent);
    watchRatio();
    fit();
  });

  return {
    game,
    dispose() {
      disposed = true;
      stopUnlock();
      stopGestures();
      gate.stop();
      resizes.disconnect();
      ratioQuery?.removeEventListener('change', onRatioChange);
      // Phaser destroys a game on its next frame, and a hidden page may draw
      // none. Until then the old scene would still hear keys and the bus, so
      // it is retired first, right now.
      scene.retire();
      game.destroy(true);
    },
  };
}
