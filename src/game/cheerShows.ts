import type { GameObjects, Scene, Tweens } from 'phaser';
import { REWARDS } from '../config';
import { parrotAt, rainbowAt, rainbowPlace, type CheerShow } from '../logic/cheerShows';
import { gardenLayout } from '../logic/garden';
import { reducedMotion } from './sky';

/** The rainbow is in front of the sun and its rays (-29), behind the rain and the clouds; the parrots in front of the clouds (-20), behind the garden (-14). */
const DEPTH = { rainbow: -27, parrots: -17 } as const;

/** The steps a full rainbow is drawn in. */
const STEPS = 60;

const WINGS = { up: 'cotorraUp', down: 'cotorraDown' } as const;

type SkyShow = Exclude<CheerShow, 'dance'>;

/** Loads the parrot's pictures; call it from the scene's `preload()`. */
export function loadParrots(scene: Scene) {
  for (const key of Object.values(WINGS)) {
    scene.load.svg(key, `${import.meta.env.BASE_URL}garden/${key}.svg`, { scale: REWARDS.shows.parrots.textureScale });
  }
}

/**
 * The cheers' shows in the sky (SPEC: Rewards, Cheer every 10 hits): the
 * rainbow and the flock of parrots. The garden does the dance. How they move
 * is pure logic (`src/logic/cheerShows.ts`); this draws it, behind the
 * letters, laid out from the screen's size at each frame. It runs on real
 * frames and changes nothing in the game.
 */
export class CheerShows {
  readonly #scene: Scene;
  readonly #playHeight: () => number;
  readonly #rainbow: GameObjects.Graphics;
  readonly #parrots: readonly GameObjects.Image[];
  readonly #tweens = new Map<SkyShow, Tweens.Tween>();

  constructor(scene: Scene, playHeight: () => number) {
    this.#scene = scene;
    this.#playHeight = playHeight;
    this.#rainbow = scene.add.graphics().setDepth(DEPTH.rainbow);
    this.#parrots = Array.from({ length: REWARDS.shows.parrots.count }, () =>
      scene.add.image(0, 0, WINGS.up).setDepth(DEPTH.parrots).setVisible(false),
    );
  }

  /** The show on now, for the debug hook, or null. */
  get showing(): SkyShow | null {
    return [...this.#tweens.keys()].at(-1) ?? null;
  }

  /** Starts a show, from its beginning if it's already on. With reduced motion the rainbow only fades in and out, and no parrots come. */
  play(show: SkyShow) {
    const still = reducedMotion();
    if (show === 'parrots' && still) return;
    this.#end(show);
    const draw = show === 'rainbow' ? (t: number) => this.#drawRainbow(t, still) : (t: number) => this.#moveParrots(t);
    const tween = this.#scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: REWARDS.shows[show].ms,
      onUpdate: (counter) => draw(counter.getValue() ?? 1),
      onComplete: () => this.#end(show),
    });
    this.#tweens.set(show, tween);
  }

  /** Ends them at once, for a new game or the title screen. */
  reset() {
    this.#end('rainbow');
    this.#end('parrots');
  }

  #end(show: SkyShow) {
    this.#tweens.get(show)?.remove();
    this.#tweens.delete(show);
    if (show === 'rainbow') this.#rainbow.clear();
    else for (const parrot of this.#parrots) parrot.setVisible(false);
  }

  #drawRainbow(t: number, still: boolean) {
    const { colors, bandOfRadius } = REWARDS.shows.rainbow;
    const { width, height } = this.#scene.scale;
    const playHeight = this.#playHeight();
    const { x, y, radius } = rainbowPlace(width, gardenLayout(width, height, playHeight).ground);
    const { drawn, alpha } = rainbowAt(t, still);
    const steps = Math.ceil(STEPS * drawn);
    this.#rainbow.clear();
    colors.forEach((color, band) => {
      const outer = radius * (1 - band * bandOfRadius);
      const inner = outer - radius * bandOfRadius;
      this.#rainbow.fillStyle(Number.parseInt(color.slice(1), 16), alpha);
      // Strips side by side rather than a thick line, whose joints would show through each other.
      for (let i = 0; i < steps; i += 1) {
        const a = Math.PI * (1 + Math.min(i / STEPS, drawn));
        const b = Math.PI * (1 + Math.min((i + 1) / STEPS, drawn));
        const [ax, ay, bx, by] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
        this.#rainbow
          .fillTriangle(x + ax * inner, y + ay * inner, x + ax * outer, y + ay * outer, x + bx * outer, y + by * outer)
          .fillTriangle(x + ax * inner, y + ay * inner, x + bx * outer, y + by * outer, x + bx * inner, y + by * inner);
      }
    });
  }

  #moveParrots(t: number) {
    const { width, height } = this.#scene.scale;
    const size = Math.min(width, height) * REWARDS.shows.parrots.sizeOfShorterSide;
    this.#parrots.forEach((parrot, i) => {
      const { x, y, wingsUp } = parrotAt(t, i, width, this.#playHeight(), size);
      const key = wingsUp ? WINGS.up : WINGS.down;
      if (parrot.texture.key !== key) parrot.setTexture(key);
      parrot.setPosition(x, y).setScale(size / parrot.width).setVisible(true);
    });
  }
}
