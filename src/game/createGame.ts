import { AUTO, Core, Game, Scale, Sound } from 'phaser';
import { audioUnlock, webAudioUnlocker } from '../audio/unlock.ts';
import { LOOK } from '../config.ts';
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
 * `webAudio: false` (`?webaudio=0`, SPEC: Debug, Audio switches) makes it with
 * no audio at all: no audio context, so no sound effects.
 */
export function createGame(
  parent: HTMLElement,
  bus: EventBus,
  { webAudio = true }: { webAudio?: boolean } = {},
): MountedGame {
  const scene = new PlayScene(bus, sceneLink);
  const initial = deviceSize(parent);
  const game = new Game({
    type: AUTO,
    parent,
    backgroundColor: LOOK.sky,
    scale: { mode: Scale.NONE, width: initial.width, height: initial.height, zoom: initial.zoom },
    scene: [scene],
    ...(webAudio ? {} : { audio: { noAudio: true } }),
  });

  // The first key press, click or tap lets the sound effects play (SPEC: Audio).
  const stopUnlock = audioUnlock.add(
    webAudioUnlocker(() => (game.sound instanceof Sound.WebAudioSoundManager ? game.sound.context : null)),
  );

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
    resizes.observe(parent);
    watchRatio();
    fit();
  });

  return {
    game,
    dispose() {
      disposed = true;
      stopUnlock();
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
