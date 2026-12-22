import type { GameObjects, Scene, Tweens } from 'phaser';
import { CELEBRATION, WEATHER } from '../config';
import { sunRays, sunSpecks, type SunMoves } from '../logic/sunRays';
import type { SunPlace } from '../logic/weather';

/** A move the rays make for a moment, on top of their pulse. */
export type SunMove = keyof SunMoves;

const MOVE_MS: Readonly<Record<SunMove, number>> = {
  stretch: WEATHER.sun.rays.stretchMs,
  spin: WEATHER.sun.rays.spinMs,
  celebrate: CELEBRATION.ms,
};

/**
 * Draws the sun's rays and its specks of light (SPEC: Rewards, Sun). How
 * they look at each moment comes from `src/logic/sunRays.ts`; this keeps how
 * far through each move is, and draws a frame when `draw()` is called. It
 * runs on real frames and changes nothing in the game.
 */
export class SunRays {
  readonly #scene: Scene;
  readonly #graphics: GameObjects.Graphics;
  readonly #tweens = new Map<SunMove, Tweens.Tween>();
  readonly #at: Record<SunMove, number | null> = { stretch: null, spin: null, celebrate: null };

  constructor(scene: Scene, depth: number) {
    this.#scene = scene;
    this.#graphics = scene.add.graphics().setDepth(depth);
  }

  /** The biggest move on now, for the debug hook; null when the sun only shines. */
  get move(): SunMove | null {
    return (['celebrate', 'spin', 'stretch'] as const).find((move) => this.#at[move] !== null) ?? null;
  }

  /** Starts a move, from its beginning if it's already on. */
  play(move: SunMove) {
    this.#tweens.get(move)?.remove();
    this.#at[move] = 0;
    const tween = this.#scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: MOVE_MS[move],
      onUpdate: (counter) => {
        this.#at[move] = counter.getValue() ?? 1;
      },
      onComplete: () => this.#end(move),
    });
    this.#tweens.set(move, tween);
  }

  /** Ends every move at once, for a new game or the title screen. */
  reset() {
    for (const [move, tween] of [...this.#tweens]) {
      tween.remove();
      this.#end(move);
    }
  }

  /** Draws the rays round the sun at `place` (device pixels), at real time `timeMs`, under a sky dimmed by `dim` (0 to 1). */
  draw(timeMs: number, { x, y, radius }: SunPlace, dim: number, still: boolean) {
    const { rays, specks } = WEATHER.sun;
    const base = radius * rays.halfWidth;
    const tip = radius * rays.tipRadius;
    this.#graphics.clear();
    for (const { angle, inner, outer, color } of sunRays(timeMs, dim, this.#at, still)) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // Out along the ray, then across it.
      const point = (out: number, across: number) => ({ x: x + cos * out - sin * across, y: y + sin * out + cos * across });
      const from = inner * radius;
      // The tip is a circle that reaches the ray's end.
      const to = Math.max(from, outer * radius - tip);
      const [a, b, c, d] = [point(from, -base), point(to, -tip), point(to, tip), point(from, base)] as const;
      this.#graphics
        .fillStyle(Number.parseInt(color.slice(1), 16), 1)
        .fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y)
        .fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y)
        .fillCircle(x + cos * to, y + sin * to, tip);
    }
    for (const { angle, distance, alpha } of sunSpecks(timeMs, dim, still)) {
      this.#graphics
        .fillStyle(specks.color, alpha)
        .fillCircle(x + Math.cos(angle) * distance * radius, y + Math.sin(angle) * distance * radius, radius * specks.radius);
    }
  }

  #end(move: SunMove) {
    this.#at[move] = null;
    this.#tweens.delete(move);
  }
}
