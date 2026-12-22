import type { GameObjects, Scene, Tweens } from 'phaser';
import { GARDEN } from '../config';
import { addButterfly, flutter, resettle, wings, type ButterflyPerch, type Flock } from '../logic/butterflies';
import type { PlantName } from '../logic/garden';
import type { Point } from '../logic/starBurst';

/** In front of the garden and the coquí (-9), behind the fancy letters (-5) and the letters (0). */
const DEPTH = -6;
const KEY = 'mariposa';

/** Where a perch is on screen now, in device pixels, and how wide a butterfly at rest is there. */
export type PerchPlace = (perch: ButterflyPerch) => Point & { readonly size: number };

/** A butterfly on screen: flying to its perch, on it, or (with no perch) flying away. */
interface Flier {
  readonly image: GameObjects.Image;
  perch: ButterflyPerch | null;
  from: Point & { readonly size: number };
  /** How far along its flight it is; 1 is at its perch. */
  readonly flight: { t: number };
  tween: Tweens.Tween | null;
}

/** Loads the butterfly's picture; call it from the scene's `preload()`. */
export function loadButterflies(scene: Scene) {
  scene.load.svg(KEY, `${import.meta.env.BASE_URL}garden/${KEY}.svg`, { scale: GARDEN.textureScale });
}

/**
 * The butterflies some caught letters turn into (SPEC: Rewards, Fancy hits).
 * Each flutters from where the letter was to a plant, and stays there,
 * slowly moving its wings. Which plant is pure logic
 * (`src/logic/butterflies.ts`); the garden says where that is on screen, so
 * they move with the plants and the screen's size. It all runs on real
 * frames and changes nothing in the game.
 */
export class Butterflies {
  readonly #scene: Scene;
  readonly #place: PerchPlace;
  #flock: Flock = [];
  readonly #fliers = new Map<number, Flier>();
  #nextId = 0;

  constructor(scene: Scene, place: PerchPlace) {
    this.#scene = scene;
    this.#place = place;
  }

  /** The plants they're on, or on their way to, oldest first. */
  plants(): PlantName[] {
    return this.#flock.map((butterfly) => butterfly.plant);
  }

  /** A letter caught at `at` (device pixels), `size` wide, turns into a butterfly of its color. */
  add(at: Point, size: number, color: string, level: number) {
    const id = this.#nextId;
    this.#nextId += 1;
    const image = this.#scene.add
      .image(at.x, at.y, KEY)
      .setDepth(DEPTH)
      .setTint(Number.parseInt(color.slice(1), 16));
    this.#fliers.set(id, { image, perch: null, from: { x: at.x, y: at.y, size }, flight: { t: 0 }, tween: null });
    this.#apply(addButterfly(this.#flock, id, at.x / this.#scene.scale.width, level));
  }

  /** The garden is at this level now: those on a plant that's gone find another. */
  resettle(level: number) {
    this.#apply(resettle(this.#flock, level));
  }

  /** Moves them along; call it every frame. `timeMs` is real time. */
  update(timeMs: number) {
    for (const [id, flier] of this.#fliers) {
      const { image, flight } = flier;
      const at = this.#whereabouts(flier);
      // Each beats its wings a little out of step with the others.
      const open = wings(timeMs + id * 370, flight.t < 1);
      const scale = at.size / image.width;
      image
        .setPosition(at.x, at.y)
        .setScale(scale * open, scale)
        .setAngle(flight.t < 1 ? Math.sin(flight.t * Math.PI * 6) * GARDEN.butterflies.tiltDegrees : restAngle(id))
        .setAlpha(flier.perch === null ? 1 - flight.t : 1);
    }
  }

  /** None at once, for a new game or the title screen. */
  reset() {
    for (const id of [...this.#fliers.keys()]) this.#destroy(id);
    this.#flock = [];
  }

  #apply({ flock, leaving }: { flock: Flock; leaving: readonly number[] }) {
    const before = this.#flock;
    this.#flock = flock;
    for (const id of leaving) this.#fly(id, null);
    for (const { id, plant, spot } of flock) {
      const was = before.find((other) => other.id === id);
      if (was?.plant !== plant || was.spot !== spot) this.#fly(id, { plant, spot });
    }
  }

  /** Sends it off from where it is now to `perch`, or (null) up and away. */
  #fly(id: number, perch: ButterflyPerch | null) {
    const flier = this.#fliers.get(id);
    if (flier === undefined) return;
    if (flier.tween !== null || flier.perch !== null) flier.from = this.#whereabouts(flier);
    flier.tween?.remove();
    flier.perch = perch;
    flier.flight.t = 0;
    flier.tween = this.#scene.tweens.add({
      targets: flier.flight,
      t: 1,
      duration: GARDEN.butterflies.flyMs,
      onComplete: () => {
        flier.tween = null;
        if (perch === null) this.#destroy(id);
      },
    });
  }

  #whereabouts({ perch, from, flight }: Flier): Point & { readonly size: number } {
    const { width, height } = this.#scene.scale;
    const to = perch === null ? { x: from.x, y: from.y - height * 0.5, size: from.size } : this.#place(perch);
    if (flight.t >= 1) return to;
    const sway = Math.min(width, height) * GARDEN.butterflies.swayOfShorterSide;
    return { ...flutter(flight.t, from, to, sway), size: from.size + (to.size - from.size) * flight.t };
  }

  #destroy(id: number) {
    const flier = this.#fliers.get(id);
    this.#fliers.delete(id);
    flier?.tween?.remove();
    flier?.image.destroy();
  }
}

/** At rest each leans its own way, so they don't look stamped. */
function restAngle(id: number): number {
  return [-18, 14, -8, 22][id % 4] ?? 0;
}
