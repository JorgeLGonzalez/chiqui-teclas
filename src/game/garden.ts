import type { GameObjects, Scene, Tweens } from 'phaser';
import { GARDEN, LOOK, REWARDS } from '../config';
import { danceAt } from '../logic/cheerShows';
import { mixColors } from '../logic/color';
import {
  coquiPerch,
  droopAt,
  gardenLayout,
  plantCenter,
  plantOrder,
  plantsAt,
  type GardenPlant,
  type PlantName,
} from '../logic/garden';
import type { Point } from '../logic/starBurst';
import { Butterflies, loadButterflies } from './butterflies';
import { Coqui, loadCoqui, type Perch } from './coqui';
import { reducedMotion } from './sky';

/**
 * Draw order: behind the letters (depth 0) and the fancy letters (-5), in
 * front of the sky (`sky.ts`). The grass is in front of the plants' feet;
 * taller plants stand behind shorter ones.
 */
const DEPTH = { plants: -14, grass: -10 } as const;

/** A plant in the garden: its picture, how far it has grown (0 to 1), and whether it's on its way out. */
interface Growing {
  readonly plant: GardenPlant;
  readonly image: GameObjects.Image;
  readonly grown: { share: number };
  leaving: boolean;
}

/** Loads the plants' pictures; call it from the scene's `preload()`. */
export function loadGarden(scene: Scene) {
  for (const { name } of GARDEN.plants) {
    scene.load.svg(gardenKey(name), `${import.meta.env.BASE_URL}garden/${name}.svg`, { scale: GARDEN.textureScale });
  }
  loadCoqui(scene);
  loadButterflies(scene);
}

/**
 * The garden along the bottom of the play area (SPEC: Rewards, Garden):
 * grass, the soil below it behind the keyboard, and a plant for each level. `show()` is given the level; a new
 * plant grows from the ground, and one lost to a level drop shrinks away
 * (with reduced motion they fade in and out). Under the clouds the plants
 * droop a little and darken with the sky. The coquí lives in it, in the
 * bromeliad (`coqui`). Everything is laid out from the
 * screen's size, so a resize redraws it in place.
 *
 * It all runs on real frames and changes nothing in the game.
 */
export class Garden {
  readonly #scene: Scene;
  readonly #playHeight: () => number;
  readonly #grass: GameObjects.Graphics;
  /** The plants, in the order she grew them. */
  #growing: Growing[] = [];
  readonly #droop = { share: 0 };
  #droopTween: Tweens.Tween | null = null;
  /** How far through its dance the garden is; null when it isn't dancing. */
  #dance: number | null = null;
  #danceTween: Tweens.Tween | null = null;
  #shown = false;
  /** The coquí, in the bromeliad, or on the grass in its spot before it grows. */
  readonly coqui: Coqui;
  /** The butterflies caught letters turned into, on the plants. */
  readonly #butterflies: Butterflies;
  #level = 1;

  constructor(scene: Scene, playHeight: () => number) {
    this.#scene = scene;
    this.#playHeight = playHeight;
    this.#grass = scene.add.graphics().setDepth(DEPTH.grass);
    this.coqui = new Coqui(scene, (at) => this.#coquiPerch(at));
    this.#butterflies = new Butterflies(scene, ({ plant, spot }) => {
      const { across, up } = GARDEN.butterflies.spots[spot] ?? GARDEN.butterflies.spots[0];
      const { width, height } = scene.scale;
      const { band, ground } = gardenLayout(width, height, playHeight());
      const image = this.#growing.find((growing) => growing.plant.name === plant)?.image;
      return {
        x: (image?.x ?? width / 2) + across * (image?.displayWidth ?? 0),
        y: ground - up * (image?.displayHeight ?? 0),
        size: band * GARDEN.butterflies.sizeOfBand,
      };
    });
  }

  /**
   * Shows the garden for this level: a plant grows for each level gained,
   * and shrinks away for each one lost. With `grow` false (a new game) they
   * are all there at once.
   */
  show(level: number, { grow = true } = {}) {
    this.#shown = true;
    const want = plantsAt(level);
    const staying = this.#growing.filter((growing) => !growing.leaving);
    for (const growing of staying.slice(want.length)) this.#remove(growing);
    for (const plant of want.slice(staying.length)) this.#add(plant, grow);
    this.#level = level;
    this.#butterflies.resettle(level);
    this.layout();
    this.coqui.show();
  }

  /** A letter caught at `at`, this size and color, turns into a butterfly that settles on a plant. */
  addButterfly(at: Point, fontSize: number, color: string) {
    this.#butterflies.add(at, fontSize * GARDEN.butterflies.startOfFontSize, color, this.#level);
  }

  /** The plants with a butterfly on them, or on its way, oldest first. */
  butterflies(): PlantName[] {
    return this.#butterflies.plants();
  }

  /** Moves the butterflies along; call it every frame. `timeMs` is real time. */
  update(timeMs: number) {
    this.#butterflies.update(timeMs);
  }

  /** A cheer's show: the plants sway and bounce to a beat, and the coquí hops along. Not with reduced motion. */
  dance() {
    if (reducedMotion()) return;
    this.#danceTween?.remove();
    this.#danceTween = this.#scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: REWARDS.shows.dance.ms,
      onUpdate: (counter) => this.#danceTo(counter.getValue() ?? 1),
      onComplete: () => {
        this.#danceTween = null;
        this.#danceTo(null);
      },
    });
    this.coqui.dance();
  }

  /** Whether the plants are dancing, for the debug hook. */
  get dancing(): boolean {
    return this.#danceTween !== null;
  }

  #danceTo(t: number | null) {
    this.#dance = t;
    for (const growing of this.#growing) this.#pose(growing);
  }

  /** The plants droop and darken as the clouds come, and perk up as they go. */
  weather(clouds: number) {
    this.#droopTween?.remove();
    this.#droopTween = this.#scene.tweens.add({
      targets: this.#droop,
      share: droopAt(clouds),
      duration: GARDEN.growMs,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        for (const growing of this.#growing) this.#pose(growing);
      },
    });
  }

  /** No garden at once, for the title screen or before a new game. */
  reset() {
    for (const growing of this.#growing) this.#destroy(growing);
    this.#growing = [];
    this.#droopTween?.remove();
    this.#droopTween = null;
    this.#droop.share = 0;
    this.#danceTween?.remove();
    this.#danceTween = null;
    this.#dance = null;
    this.#shown = false;
    this.#grass.clear();
    this.coqui.reset();
    this.#butterflies.reset();
  }

  /** The plants in the garden now, not counting any on their way out. */
  plants(): PlantName[] {
    return this.#growing.filter((growing) => !growing.leaving).map((growing) => growing.plant.name);
  }

  /** Redraws the grass, the soil and the plants for the screen's size now. */
  layout() {
    this.#grass.clear();
    if (!this.#shown) return;
    const { width, height } = this.#scene.scale;
    const playHeight = this.#playHeight();
    const { grass } = gardenLayout(width, height, playHeight);
    const top = playHeight - grass;
    const outline = Math.max(1, grass * GARDEN.grassOutlineOfGrass);
    const bump = grass * 0.55;
    // The soil fills the rest of the screen, behind the keyboard; with no keyboard there's none.
    if (height > playHeight) {
      this.#grass.fillStyle(hex(GARDEN.soilColor), 1).fillRect(0, playHeight, width, height - playHeight);
      this.#grass.fillStyle(hex(GARDEN.soilShadeColor), 1).fillRect(0, playHeight, width, grass * GARDEN.soilShadeOfGrass);
    }
    // Gentle bumps along its top: the outline color first, a little bigger, then the grass on it.
    for (const [color, grow] of [
      [LOOK.outline, outline],
      [GARDEN.grassColor, 0],
    ] as const) {
      this.#grass.fillStyle(hex(color), 1);
      this.#grass.fillRect(0, top + bump * 0.5 - grow, width, playHeight - top - bump * 0.5 + grow);
      for (let x = bump * 0.6; x < width + bump; x += bump * 1.4) {
        this.#grass.fillCircle(x, top + bump * 0.5, bump * 0.8 + grow);
      }
    }
    for (const growing of this.#growing) this.#pose(growing);
    this.coqui.layout();
  }

  #add(plant: GardenPlant, grow: boolean) {
    const image = this.#scene.add
      .image(0, 0, gardenKey(plant.name))
      .setOrigin(0.5, 1)
      // Taller plants behind; later ones of the same height in front.
      .setDepth(DEPTH.plants - plant.heightOfBand + this.#growing.length / 1000);
    const growing: Growing = { plant, image, grown: { share: grow ? 0 : 1 }, leaving: false };
    this.#growing.push(growing);
    this.#pose(growing);
    if (!grow) return;
    if (reducedMotion()) {
      growing.grown.share = 1;
      image.setAlpha(0);
      this.#pose(growing);
      this.#scene.tweens.add({ targets: image, alpha: 1, duration: GARDEN.fadeMs });
      return;
    }
    this.#scene.tweens.add({
      targets: growing.grown,
      share: 1,
      duration: GARDEN.growMs,
      ease: 'Back.easeOut',
      onUpdate: () => this.#pose(growing),
    });
  }

  #remove(growing: Growing) {
    growing.leaving = true;
    this.#scene.tweens.killTweensOf(growing.grown);
    this.#scene.tweens.killTweensOf(growing.image);
    const done = () => {
      this.#growing = this.#growing.filter((other) => other !== growing);
      this.#destroy(growing);
    };
    if (reducedMotion()) {
      this.#scene.tweens.add({ targets: growing.image, alpha: 0, duration: GARDEN.fadeMs, onComplete: done });
      return;
    }
    this.#scene.tweens.add({
      targets: growing.grown,
      share: 0,
      duration: GARDEN.shrinkMs,
      ease: 'Sine.easeIn',
      onUpdate: () => this.#pose(growing),
      onComplete: done,
    });
  }

  #destroy(growing: Growing) {
    this.#scene.tweens.killTweensOf(growing.grown);
    this.#scene.tweens.killTweensOf(growing.image);
    growing.image.destroy();
  }

  /** Puts a plant in place at its size now, grown as far as it has, drooping as much as the sky says. */
  #pose({ plant, image, grown }: Growing) {
    const { width, height } = this.#scene.scale;
    const { band, ground } = gardenLayout(width, height, this.#playHeight());
    const full = (band * plant.heightOfBand) / image.height;
    const droop = this.#droop.share;
    const { lean, stretch } = danceAt(this.#dance ?? 0, plantOrder(plant));
    image
      .setPosition(plantCenter(plant, image.width * full, width), ground)
      .setScale(full * grown.share, full * grown.share * (1 - GARDEN.droop * droop) * stretch)
      .setAngle(lean)
      .setTint(Number.parseInt(mixColors('#ffffff', GARDEN.dimTint, droop).slice(1), 16));
    // The coquí sits in the bromeliad, so it rises as the bromeliad grows.
    if (plant.name === 'bromelia') this.coqui.layout();
  }

  /**
   * Where the coquí sits: at home (`at` null) in the bromeliad, as far up as
   * it has grown, or on the grass in its spot; at a spot across the screen
   * (`at`, a fraction of the width), up in the bromeliad if that's near its
   * home, on the grass if not.
   */
  #coquiPerch(at: number | null): Perch {
    const { width, height } = this.#scene.scale;
    const { band, ground } = gardenLayout(width, height, this.#playHeight());
    const bromelia = this.#growing.find((growing) => growing.plant.name === 'bromelia');
    const spot = GARDEN.plants.find((plant) => plant.name === 'bromelia') ?? { x: 0.5, heightOfBand: 0 };
    const bromeliaHeight = band * spot.heightOfBand;
    const coquiHeight = band * GARDEN.coqui.heightOfBand;
    const bromeliaCenter = plantCenter(spot, bromelia?.image.displayWidth ?? bromeliaHeight, width);
    const home = {
      x: plantCenter({ x: (bromeliaCenter + band * GARDEN.coqui.rightOfBromeliaOfBand) / width }, coquiHeight * 1.2, width),
      y: coquiPerch(ground, bromeliaHeight, bromelia?.grown.share ?? 0),
      height: coquiHeight,
    };
    if (at === null) return home;
    const x = plantCenter({ x: at }, coquiHeight * 1.2, width);
    const inBromelia = Math.abs(x - home.x) <= band * GARDEN.coqui.bromeliaReachOfBand;
    return { x, y: inBromelia ? home.y : ground, height: coquiHeight };
  }
}

/** A `#rrggbb` color as the number Phaser's shapes take. */
function hex(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}

/** The texture key for a plant's picture. */
function gardenKey(name: PlantName): string {
  return `garden:${name}`;
}
