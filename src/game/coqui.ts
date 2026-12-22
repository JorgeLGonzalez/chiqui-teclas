import type { GameObjects, Scene, Time, Tweens } from 'phaser';
import { CELEBRATION, GARDEN } from '../config';
import { coquiHop, coquiLook, type CoquiLook } from '../logic/garden';
import { reducedMotion } from './sky';

/** In front of the garden's grass (-10), behind the fancy letters (-5) and the letters (0). */
const DEPTH = -9;

const LOOKS: readonly CoquiLook[] = ['coqui', 'coquiLooksUp', 'coquiLooksSide', 'coquiSings'];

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
 * Where the coquí sits at a spot across the screen (a fraction of the
 * width), or at home in the bromeliad for null.
 */
export type PerchAt = (at: number | null) => Perch;

/**
 * The coquí, Puerto Rico's little tree frog, in the garden's bromeliad
 * (SPEC: Rewards, Coquí). At each hit it hops toward where the letter was
 * caught, looking the way it's going, and stays where it lands: up in the
 * bromeliad near its spot, on the grass elsewhere. It sings at each cheer
 * (its throat puffs out; the scene plays its song), looks up at the sky while
 * there are clouds, and at a level-up jumps for joy in place and sings all
 * through the celebration. The garden says where it sits (`perch`); with
 * reduced motion it moves without hopping and doesn't puff.
 *
 * It all runs on real frames and changes nothing in the game.
 */
export class Coqui {
  readonly #scene: Scene;
  readonly #perch: PerchAt;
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
  /** Where it's hopping from and to, across the screen (fractions of the width; null is home), and how far along. */
  #from: number | null = null;
  #at: number | null = null;
  readonly #move = { t: 1 };
  /** Which way it's looking after a hop across; null when it faces her. */
  #facing: 'left' | 'right' | null = null;
  #lookingAway: Time.TimerEvent | null = null;

  constructor(scene: Scene, perch: PerchAt) {
    this.#scene = scene;
    this.#perch = perch;
    this.#image = scene.add.image(0, 0, 'coqui').setOrigin(0.5, 1).setDepth(DEPTH).setVisible(false);
  }

  /** How it looks now, or null while it's not on screen. */
  get look(): CoquiLook | null {
    return this.#image.visible ? this.#lookNow() : null;
  }

  /** Where it sits across the screen, as a fraction of the width, or null while it's not on screen. */
  get at(): number | null {
    return this.#image.visible ? this.#spot() : null;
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
    this.#lookingAway?.remove();
    this.#lookingAway = null;
    this.#scene.tweens.killTweensOf(this.#puff);
    this.#scene.tweens.killTweensOf(this.#move);
    this.#from = null;
    this.#at = null;
    this.#move.t = 1;
    this.#facing = null;
    this.#hop.lift = 0;
    this.#hopHeight = GARDEN.coqui.hopOfHeight;
    this.#puff.scale = 1;
    this.#clouds = 0;
    this.#image.setTexture('coqui').setFlipX(false).setVisible(false);
  }

  /**
   * A hit: a little hop toward `toward`, where the letter was caught (a
   * fraction of the width), unless it's in the middle of a level-up's jumps.
   */
  hop(toward: number) {
    if (!this.#image.visible) return;
    if (this.#hopHeight !== GARDEN.coqui.hopOfHeight && this.#hopTween !== null) return;
    const from = this.#spot();
    const to = coquiHop(from, toward, GARDEN.coqui.hopMostOfWidth);
    this.#from = from;
    this.#at = to;
    this.#scene.tweens.killTweensOf(this.#move);
    this.#look(to - from);
    if (reducedMotion()) {
      // It moves without hopping.
      this.#move.t = 1;
      this.layout();
      return;
    }
    this.#move.t = 0;
    this.#scene.tweens.add({ targets: this.#move, t: 1, duration: GARDEN.coqui.hopMs, ease: 'Sine.easeInOut' });
    this.#jump(GARDEN.coqui.hopOfHeight, GARDEN.coqui.hopMs, 1);
  }

  /** Looks the way it's going for the hop and a moment after, or at her for a hop in place. */
  #look(across: number) {
    this.#lookingAway?.remove();
    this.#lookingAway = null;
    this.#facing = Math.abs(across) < 1e-6 ? null : across < 0 ? 'left' : 'right';
    if (this.#facing === null) return;
    this.#lookingAway = this.#scene.time.delayedCall(GARDEN.coqui.hopMs + GARDEN.coqui.lookAfterHopMs, () => {
      this.#lookingAway = null;
      this.#facing = null;
      this.layout();
    });
  }

  /** Where it sits now, or is hopping to, as a fraction of the width. */
  #spot(): number {
    return this.#at ?? this.#perch(null).x / this.#scene.scale.width;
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
    const start = this.#perch(this.#from);
    const end = this.#perch(this.#at);
    const t = this.#move.t;
    const x = start.x + (end.x - start.x) * t;
    const y = start.y + (end.y - start.y) * t;
    const { height } = end;
    const look = this.#lookNow();
    if (this.#image.texture.key !== look) this.#image.setTexture(look);
    // Drawn looking right; mirrored to look left.
    this.#image.setFlipX(look === 'coquiLooksSide' && this.#facing === 'left');
    const scale = (height / this.#image.height) * this.#puff.scale;
    this.#image.setPosition(x, y - this.#hop.lift * height * this.#hopHeight).setScale(scale);
  }

  #lookNow(): CoquiLook {
    return coquiLook(this.#singing !== null, this.#clouds, this.#facing !== null);
  }
}
