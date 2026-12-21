import type { GameObjects, Scene } from 'phaser';
import { CELEBRATION, LOOK } from '../config';

/** Over the letters, which hold during the celebration, and the cheer's stars. */
const DEPTH = 12;

/** The size each flower's picture is drawn at, in pixels; it's scaled to the screen. */
const PICTURE = 64;

/** A flower falling, and the tween that moves it. */
interface Flower {
  readonly image: GameObjects.Image;
  readonly fall: { t: number };
}

/**
 * The level-up's flower shower (SPEC: Rewards, Level-up celebration):
 * flowers in the garden's colors rain down the play area, swaying and
 * spinning, and fade out near the bottom. The flowers are drawn and made
 * once, when the scene starts, so the first level-up doesn't stutter while
 * it makes them (issue #52's freeze came from work done in a frame). No
 * randomness: they're spread across the width evenly. It changes nothing in
 * the game, and the scene leaves it out with reduced motion.
 */
export class FlowerShower {
  readonly #scene: Scene;
  readonly #flowers: Flower[] = [];

  constructor(scene: Scene) {
    this.#scene = scene;
    const keys = CELEBRATION.flowerColors.map((color, i) => drawFlower(scene, color, i));
    for (let i = 0; i < CELEBRATION.flowers; i += 1) {
      const key = keys[i % keys.length] ?? 'flower-0';
      const image = scene.add.image(0, 0, key).setDepth(DEPTH).setVisible(false);
      this.#flowers.push({ image, fall: { t: 0 } });
    }
  }

  /** Starts the shower over a play area this size, in device pixels. */
  play(width: number, playHeight: number, shorterSide: number) {
    const size = shorterSide * CELEBRATION.flowerOfShorterSide;
    this.#flowers.forEach((flower, i) => {
      // Across, spread evenly by the golden ratio, so they don't line up.
      const x = fraction(i * 0.618034 + 0.07) * width;
      const turn = (i % 2 === 0 ? 1 : -1) * CELEBRATION.spins * 360;
      this.#scene.tweens.killTweensOf(flower.fall);
      flower.fall.t = 0;
      flower.image.setScale(size / PICTURE).setAlpha(1).setVisible(false);
      this.#scene.tweens.add({
        targets: flower.fall,
        t: 1,
        duration: CELEBRATION.fallMs,
        delay: i * CELEBRATION.staggerMs,
        onStart: () => flower.image.setVisible(true),
        onUpdate: () => {
          const { t } = flower.fall;
          flower.image
            .setPosition(
              x + Math.sin(t * Math.PI * 2 + i) * width * CELEBRATION.swayOfWidth,
              -size + t * (playHeight * 0.95 + size),
            )
            .setAngle(t * turn)
            .setAlpha(t > 0.75 ? (1 - t) / 0.25 : 1);
        },
        onComplete: () => flower.image.setVisible(false),
      });
    });
  }

  /** Stops it at once, for a new game or the title screen. */
  stop() {
    for (const flower of this.#flowers) {
      this.#scene.tweens.killTweensOf(flower.fall);
      flower.image.setVisible(false);
    }
  }
}

/** Draws a five-petal flower in `color`, with a yellow (or orange) heart and the letters' outline, as a texture. */
function drawFlower(scene: Scene, color: string, index: number): string {
  const key = `flower-${index}`;
  if (scene.textures.exists(key)) return key;
  const middle = PICTURE / 2;
  const petal = PICTURE * 0.2;
  const reach = PICTURE * 0.21;
  const outline = PICTURE * 0.05;
  const graphics = scene.make.graphics({}, false);
  for (const [fill, grow] of [
    [LOOK.outline, outline],
    [color, 0],
  ] as const) {
    graphics.fillStyle(hex(fill), 1);
    for (let p = 0; p < 5; p += 1) {
      const angle = (p / 5) * Math.PI * 2 - Math.PI / 2;
      graphics.fillCircle(middle + Math.cos(angle) * reach, middle + Math.sin(angle) * reach, petal + grow);
    }
  }
  graphics.fillStyle(hex(LOOK.outline), 1).fillCircle(middle, middle, PICTURE * 0.11 + outline);
  graphics.fillStyle(hex(color === '#ffd23f' ? '#ff9f1c' : '#ffd23f'), 1).fillCircle(middle, middle, PICTURE * 0.11);
  graphics.generateTexture(key, PICTURE, PICTURE);
  graphics.destroy();
  return key;
}

function hex(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}

function fraction(value: number): number {
  return value - Math.floor(value);
}
