import type { GameObjects, Scene, Time, Tweens } from 'phaser';
import { CELEBRATION, GARDEN } from '../config';
import { coquiLook, type CoquiLook } from '../logic/garden';
import { reducedMotion } from './sky';

/** In front of the garden's grass (-10), behind the fancy letters (-5) and the letters (0). */
const DEPTH = -9;

const LOOKS: readonly CoquiLook[] = ['coqui', 'coquiLooksUp', 'coquiSings'];

/** Where the coquí sits: the middle of its feet, and its height, in device pixels. */
export interface Perch {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

/** Loads the coquí's looks; call it from the scene's `preload()`. */
export function loadCoqui(scene: Scene) {
  for (const look of LOOKS) {
    scene.load.svg(look, `${import.meta.env.BASE_URL}garden/${look}.svg`, { scale: GARDEN.textureScale });
  }
}

/**
 * The coquí, Puerto Rico's little tree frog, in the garden's bromeliad
 * (SPEC: Rewards, Coquí). It hops at each hit, sings at each cheer (its
 * throat puffs out; the scene plays its song), looks up at the sky while
 * there are clouds, and at a level-up jumps for joy and sings all through
 * the celebration. The garden says where it sits (`perch`); with reduced
 * motion it doesn't hop or puff, and only its look changes.
 *
 * It all runs on real frames and changes nothing in the game.
 */
export class Coqui {
  readonly #scene: Scene;
  readonly #perch: () => Perch;
  readonly #image: GameObjects.Image;
  /** How far up its hop it is, from 0 to 1. */
  readonly #hop = { lift: 0 };
  /** How high a hop goes now, as a share of its height: higher for a level-up's jumps. */
  #hopHeight: number = GARDEN.coqui.hopOfHeight;
  /** How far its throat is puffed out, as a scale. */
  readonly #puff = { scale: 1 };
  #hopTween: Tweens.Tween | null = null;
  #singing: Time.TimerEvent | null = null;
  #clouds = 0;

  constructor(scene: Scene, perch: () => Perch) {
    this.#scene = scene;
    this.#perch = perch;
    this.#image = scene.add.image(0, 0, 'coqui').setOrigin(0.5, 1).setDepth(DEPTH).setVisible(false);
  }

  /** How it looks now, or null while it's not on screen. */
  get look(): CoquiLook | null {
    return this.#image.visible ? this.#lookNow() : null;
  }

  /** Puts it on screen, sitting. */
  show() {
    this.#image.setVisible(true);
    this.layout();
  }

  /** Off the screen at once, for the title screen or before a new game. */
  reset() {
    this.#hopTween?.remove();
    this.#hopTween = null;
    this.#singing?.remove();
    this.#singing = null;
    this.#scene.tweens.killTweensOf(this.#puff);
    this.#hop.lift = 0;
    this.#hopHeight = GARDEN.coqui.hopOfHeight;
    this.#puff.scale = 1;
    this.#clouds = 0;
    this.#image.setTexture('coqui').setVisible(false);
  }

  /** A hit: a little hop, unless it's in the middle of a level-up's jumps. */
  hop() {
    if (this.#hopHeight !== GARDEN.coqui.hopOfHeight && this.#hopTween !== null) return;
    this.#jump(GARDEN.coqui.hopOfHeight, GARDEN.coqui.hopMs, 1);
  }

  /** A cheer: it sings, its throat puffing out twice, for `GARDEN.coqui.singMs`. */
  sing() {
    this.#sing(GARDEN.coqui.singMs, 2);
  }

  /** A level-up: it jumps for joy and sings all through the celebration. */
  celebrate() {
    this.#jump(CELEBRATION.coquiHopOfHeight, CELEBRATION.coquiHopMs, CELEBRATION.coquiHops);
    this.#sing(CELEBRATION.ms, Math.round(CELEBRATION.ms / (GARDEN.coqui.singMs / 2)));
  }

  #jump(height: number, ms: number, times: number) {
    if (!this.#image.visible || reducedMotion()) return;
    this.#hopTween?.remove();
    this.#hop.lift = 0;
    this.#hopHeight = height;
    this.#hopTween = this.#scene.tweens.add({
      targets: this.#hop,
      lift: 1,
      duration: ms / 2,
      ease: 'Sine.easeOut',
      yoyo: true,
      repeat: times - 1,
      onUpdate: () => this.layout(),
      onComplete: () => {
        this.#hopTween = null;
        this.#hopHeight = GARDEN.coqui.hopOfHeight;
        this.layout();
      },
    });
  }

  /** Sings for `ms`, its throat puffing out `puffs` times. */
  #sing(ms: number, puffs: number) {
    if (!this.#image.visible) return;
    this.#singing?.remove();
    this.#singing = this.#scene.time.delayedCall(ms, () => {
      this.#singing = null;
      this.layout();
    });
    this.#scene.tweens.killTweensOf(this.#puff);
    this.#puff.scale = 1;
    if (!reducedMotion()) {
      this.#scene.tweens.add({
        targets: this.#puff,
        scale: GARDEN.coqui.puffScale,
        duration: ms / (puffs * 2),
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: puffs - 1,
        onUpdate: () => this.layout(),
      });
    }
    this.layout();
  }

  /** The weather changed: it looks up while there are clouds. */
  weather(clouds: number) {
    this.#clouds = clouds;
    this.layout();
  }

  /** Puts it in its perch at the screen's size now, in its look, hopping and puffed as far as it is. */
  layout() {
    if (!this.#image.visible) return;
    const { x, y, height } = this.#perch();
    const look = this.#lookNow();
    if (this.#image.texture.key !== look) this.#image.setTexture(look);
    const scale = (height / this.#image.height) * this.#puff.scale;
    this.#image.setPosition(x, y - this.#hop.lift * height * this.#hopHeight).setScale(scale);
  }

  #lookNow(): CoquiLook {
    return coquiLook(this.#singing !== null, this.#clouds);
  }
}
