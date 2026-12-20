import { AUTO, Game, Scale } from 'phaser';
import { sceneLink } from '../debug/sceneLink.ts';
import type { EventBus } from './bus.ts';
import { PlayScene } from './scenes/PlayScene.ts';

export interface MountedGame {
  readonly game: Game;
  /** Stops the scene at once, then destroys the game. */
  dispose(): void;
}

export function createGame(parent: HTMLElement, bus: EventBus): MountedGame {
  const scene = new PlayScene(bus, sceneLink);
  const game = new Game({
    type: AUTO,
    parent,
    backgroundColor: '#87ceeb',
    scale: { mode: Scale.RESIZE, width: '100%', height: '100%' },
    scene: [scene],
  });
  return {
    game,
    dispose() {
      // Phaser destroys a game on its next frame, and a hidden page may draw
      // none. Until then the old scene would still hear keys and the bus, so
      // it is retired first, right now.
      scene.retire();
      game.destroy(true);
    },
  };
}
