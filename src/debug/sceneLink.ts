/**
 * How the debug hook reaches the play scene (SPEC: Built for AI agents, Debug
 * hook). The scene attaches a handle when it starts and detaches it when it
 * goes away; the hook asks the link for the current one. Holding the clock is
 * kept here, so `pause()` called before the scene starts (or across React
 * StrictMode's second mount) still applies to it.
 *
 * No Phaser import: the scene implements the handle, and tests fake it.
 */
import type { Letter } from '../logic/letters';
import type { FallingLetter } from '../logic/round';
import type { WeatherView } from '../logic/weather';

/** What the play scene offers the debug hook. */
export interface DebuggableScene {
  /** The letters on screen now, positions as fractions of the play area. */
  letters(): readonly FallingLetter[];
  /** The game's weather; sunny when no game is running. */
  weather(): WeatherView;
  /** The garden's plants, in the order she grew them; none when no game is running. */
  garden(): readonly string[];
  /** The plants with a butterfly on them, or on its way, oldest first. */
  butterflies(): readonly string[];
  /** The level-up's show on now (`flowers`, `fireworks`, `choir`, `kites` or `parranda`), or null. */
  levelUpShow(): string | null;
  /** The cheer's show on now (`rainbow`, `parrots` or `dance`), or null. */
  cheerShow(): string | null;
  /** What the sun's rays are doing (`stretch`, `spin` or `celebrate`); null when they only shine. */
  sun(): string | null;
  /** How the garden's coquí looks (`coqui`, `coquiLooksUp`, `coquiLooksSide`, `coquiSings`, `coquiEats` or `coquiYum`); null when it's not on screen. */
  coqui(): string | null;
  /** Where the coquí sits across the screen, as a fraction of the width; null when it's not on screen. */
  coquiAt(): number | null;
  /** While held, real frames don't move the game; only `advance()` does. */
  holdClock(held: boolean): void;
  /**
   * Moves the game ahead by exactly `seconds` of game time, in the scene's
   * fixed steps, before returning. It doesn't wait for frames.
   *
   * @throws Error if no game is running or the game is paused
   */
  advance(seconds: number): void;
  /**
   * Puts a letter on screen now (see `Round.spawn`).
   *
   * @throws Error if no game is running, or the letter or spot can't be used
   */
  spawn(letter: Letter, x?: number): FallingLetter;
}

export interface SceneLink {
  /** Called by the scene when it starts. Returns a function that detaches it. */
  attach(scene: DebuggableScene): () => void;
  /** The attached scene, or null before it starts. */
  current(): DebuggableScene | null;
  /** Holds or releases the clock of the attached scene and of any scene attached later. */
  holdClock(held: boolean): void;
  readonly clockHeld: boolean;
}

export function createSceneLink(): SceneLink {
  let scene: DebuggableScene | null = null;
  let held = false;
  return {
    attach(next) {
      scene = next;
      next.holdClock(held);
      return () => {
        if (scene === next) {
          scene = null;
        }
      };
    },
    current: () => scene,
    holdClock(value) {
      held = value;
      scene?.holdClock(value);
    },
    get clockHeld() {
      return held;
    },
  };
}

/** The app's one link, shared by the play scene and the debug hook. Tests make their own. */
export const sceneLink: SceneLink = createSceneLink();
