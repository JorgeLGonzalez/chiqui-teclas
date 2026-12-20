import { Scene } from 'phaser';

// Placeholder until the play scene is built (task 5): shows the title,
// centered, and keeps it centered when the window is resized.
export class PlayScene extends Scene {
  constructor() {
    super('Play');
  }

  create() {
    const title = this.add
      .text(0, 0, 'Chiqui Teclas', {
        fontFamily: 'sans-serif',
        fontSize: '64px',
        color: '#ffffff',
        stroke: '#1f3a5f',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    const center = () => title.setPosition(this.scale.width / 2, this.scale.height / 2);
    center();
    this.scale.on('resize', center);
    this.events.once('shutdown', () => this.scale.off('resize', center));
  }
}
