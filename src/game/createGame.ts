import { AUTO, Game, Scale } from 'phaser';
import { PlayScene } from './scenes/PlayScene.ts';

export function createGame(parent: HTMLElement): Game {
  return new Game({
    type: AUTO,
    parent,
    backgroundColor: '#87ceeb',
    scale: { mode: Scale.RESIZE, width: '100%', height: '100%' },
    scene: [PlayScene],
  });
}
