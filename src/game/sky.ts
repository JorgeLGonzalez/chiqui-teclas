import type { GameObjects, Scene, Tweens } from 'phaser';
import { LOOK, WEATHER } from '../config';
import { mixColors } from '../logic/color';
import { rainDrops } from '../logic/rain';
import type { KeepOut } from '../logic/starBurst';
import { sunPlace, type WeatherView } from '../logic/weather';
import { SunRays, type SunMove } from './sunRays';

/** Draw order, all behind the letters (depth 0): the sun, its rays, then the rain, then the clouds. */
const DEPTH = { sun: -30, rays: -29, rain: -25, clouds: -20 } as const;

/** A cloud on screen, at its spot, or drifting in or out. */
interface Cloud {
  readonly graphics: GameObjects.Graphics;
  /** Its spot in `WEATHER.cloudSpots`. */
  readonly spot: number;
  /** How far it has drifted in: 0 is just past the right edge, 1 is at its spot. */
  drift: number;
}

/**
 * The weather, drawn behind the letters (SPEC: Rewards, Weather): the sun in
 * the top-right corner with its rays, a cloud over it for each one the round has, the sky
 * dimming toward gray, and rain. The `Round` decides the weather; this only
 * draws what `show()` is given. Everything is laid out from the screen's
 * size, so a resize redraws it in place.
 *
 * Clouds drift in from the right and drift back out when they clear; with
 * reduced motion they fade in and out in place, and the rain holds still.
 * It all runs on real frames and changes nothing in the game.
 */
export class Sky {
  readonly #scene: Scene;
  /** The play area's height, which the rain falls through. */
  readonly #playHeight: () => number;
  readonly #sun: GameObjects.Graphics;
  readonly #rays: SunRays;
  readonly #rain: GameObjects.Graphics;
  /** The clouds in place or drifting in, by spot. */
  #clouds: Cloud[] = [];
  /** Clouds drifting or fading out. */
  readonly #leaving = new Set<Cloud>();
  /** How far the sky is toward `WEATHER.darkestSky`, from 0 to 1. */
  readonly #dim = { share: 0 };
  #dimTween: Tweens.Tween | null = null;
  #raining = false;

  constructor(scene: Scene, playHeight: () => number) {
    this.#scene = scene;
    this.#playHeight = playHeight;
    this.#sun = scene.add.graphics().setDepth(DEPTH.sun);
    this.#rays = new SunRays(scene, DEPTH.rays);
    this.#rain = scene.add.graphics().setDepth(DEPTH.rain).setAlpha(0);
    this.layout();
    this.#paintSky();
  }

  /** Changes to this weather, a step at a time: clouds come and go, the sky dims or brightens, rain starts. */
  show({ clouds, raining }: WeatherView) {
    const count = Math.min(clouds, WEATHER.cloudSpots.length);
    while (this.#clouds.length < count) this.#addCloud(this.#clouds.length);
    while (this.#clouds.length > count) this.#removeNewestCloud();

    this.#dimTween?.remove();
    this.#dimTween = this.#scene.tweens.add({
      targets: this.#dim,
      share: Math.min(clouds / WEATHER.darkestAtClouds, 1),
      duration: WEATHER.skyChangeMs,
      ease: 'Sine.easeInOut',
      onUpdate: () => this.#paintSky(),
    });

    if (raining !== this.#raining) {
      this.#raining = raining;
      this.#scene.tweens.killTweensOf(this.#rain);
      this.#scene.tweens.add({ targets: this.#rain, alpha: raining ? 1 : 0, duration: WEATHER.rain.fadeInMs });
    }
  }

  /** The sun's rays stretch (a hit), spin (a cheer) or celebrate (a level-up). With reduced motion only a celebration shows, in colors. */
  shine(move: SunMove) {
    if (move !== 'celebrate' && reducedMotion()) return;
    this.#rays.play(move);
  }

  /** What the sun's rays are doing, for the debug hook; null when they only shine. */
  get sunMove(): SunMove | null {
    return this.#rays.move;
  }

  /** Sunny at once, for a new game or the title screen. */
  reset() {
    for (const cloud of [...this.#clouds, ...this.#leaving]) this.#destroyCloud(cloud);
    this.#rays.reset();
    this.#clouds = [];
    this.#leaving.clear();
    this.#dimTween?.remove();
    this.#dimTween = null;
    this.#dim.share = 0;
    this.#paintSky();
    this.#raining = false;
    this.#scene.tweens.killTweensOf(this.#rain);
    this.#rain.clear().setAlpha(0);
  }

  /** Redraws the sun and the clouds for the screen's size now. */
  layout() {
    const { x, y, radius } = this.#sunPlace();
    const { sun } = WEATHER;
    this.#sun
      .clear()
      .fillStyle(sun.glowColor, sun.glowAlpha)
      .fillCircle(x, y, radius * sun.glowScale)
      .fillStyle(sun.color, 1)
      .fillCircle(x, y, radius);
    for (const cloud of [...this.#clouds, ...this.#leaving]) this.#drawCloud(cloud);
  }

  /** The sun and its glow, in device pixels, for effects that keep clear of it. */
  sunArea(): KeepOut {
    const { x, y, radius } = this.#sunPlace();
    return { x, y, radius: radius * WEATHER.sun.glowScale };
  }

  /** Moves the sun's rays and the rain along; call it every frame. `timeMs` is real time. */
  update(timeMs: number) {
    this.#rays.draw(timeMs, this.#sunPlace(), this.#dim.share, reducedMotion());
    if (!this.#raining && this.#rain.alpha === 0) return;
    const { rain } = WEATHER;
    const { width } = this.#scene.scale;
    const shorter = Math.min(width, this.#scene.scale.height);
    const length = shorter * rain.lengthOfShorterSide;
    // With reduced motion the drops hold still where they are.
    const fallen = reducedMotion() ? 0 : (timeMs / 1000) * rain.speed;
    this.#rain.clear().lineStyle(Math.max(1, shorter * rain.widthOfShorterSide), rain.color, rain.alpha);
    for (const drop of rainDrops({ width, height: this.#playHeight(), length }, fallen)) {
      this.#rain.lineBetween(drop.x1, drop.y1, drop.x2, drop.y2);
    }
  }

  #addCloud(spot: number) {
    const cloud: Cloud = {
      graphics: this.#scene.add.graphics().setDepth(DEPTH.clouds + spot / 100),
      spot,
      drift: 0,
    };
    this.#clouds.push(cloud);
    this.#drawCloud(cloud);
    if (reducedMotion()) {
      cloud.drift = 1;
      this.#place(cloud);
      cloud.graphics.setAlpha(0);
      this.#scene.tweens.add({
        targets: cloud.graphics,
        alpha: WEATHER.cloudAlpha,
        duration: WEATHER.cloudFadeMs,
      });
      return;
    }
    this.#scene.tweens.add({
      targets: cloud,
      drift: 1,
      duration: WEATHER.cloudDriftMs,
      ease: 'Sine.easeOut',
      onUpdate: () => this.#place(cloud),
    });
  }

  /** The newest cloud is blown away: back out past the right edge, or fading in place with reduced motion. */
  #removeNewestCloud() {
    const cloud = this.#clouds.pop();
    if (cloud === undefined) return;
    this.#leaving.add(cloud);
    this.#scene.tweens.killTweensOf(cloud);
    this.#scene.tweens.killTweensOf(cloud.graphics);
    const done = () => {
      this.#leaving.delete(cloud);
      this.#destroyCloud(cloud);
    };
    if (reducedMotion()) {
      this.#scene.tweens.add({ targets: cloud.graphics, alpha: 0, duration: WEATHER.cloudFadeMs, onComplete: done });
      return;
    }
    this.#scene.tweens.add({
      targets: cloud,
      drift: 0,
      duration: WEATHER.cloudLeaveMs,
      ease: 'Sine.easeIn',
      onUpdate: () => this.#place(cloud),
      onComplete: done,
    });
  }

  #destroyCloud(cloud: Cloud) {
    this.#scene.tweens.killTweensOf(cloud);
    this.#scene.tweens.killTweensOf(cloud.graphics);
    cloud.graphics.destroy();
  }

  /** Draws a cloud's puffs around its own origin, at the screen's size now, then puts it in place. */
  #drawCloud(cloud: Cloud) {
    const size = this.#cloudSize(cloud);
    const color = WEATHER.cloudColors[cloud.spot] ?? WEATHER.cloudColors[0];
    cloud.graphics.clear().fillStyle(color, 1);
    for (const puff of WEATHER.cloudPuffs) {
      cloud.graphics.fillCircle(puff.x * size, puff.y * size, puff.r * size);
    }
    if (cloud.graphics.alpha === 1) cloud.graphics.setAlpha(WEATHER.cloudAlpha);
    this.#place(cloud);
  }

  /** Puts a cloud between just past the right edge (drift 0) and its spot (drift 1). */
  #place(cloud: Cloud) {
    const spot = WEATHER.cloudSpots[cloud.spot] ?? WEATHER.cloudSpots[0];
    const { x, y, radius } = this.#sunPlace();
    const atSpot = x + spot.dx * radius;
    const offScreen = this.#scene.scale.width + this.#cloudSize(cloud);
    cloud.graphics.setPosition(offScreen + (atSpot - offScreen) * cloud.drift, y + spot.dy * radius);
  }

  #cloudSize(cloud: Cloud): number {
    const spot = WEATHER.cloudSpots[cloud.spot] ?? WEATHER.cloudSpots[0];
    return spot.size * this.#sunPlace().radius;
  }

  /**
   * The sun's center and radius, in device pixels, from the screen's size:
   * near the top-right corner, with its glow clear of tap mode's pause button.
   */
  #sunPlace() {
    const { width, height, zoom } = this.#scene.scale;
    // The canvas is in device pixels, shown at a zoom of one over the pixel ratio.
    return sunPlace(width, height, zoom > 0 ? 1 / zoom : 1);
  }

  #paintSky() {
    this.#scene.cameras.main.setBackgroundColor(mixColors(LOOK.sky, WEATHER.darkestSky, this.#dim.share));
  }
}

/** Whether the device asks for reduced motion (SPEC: Rewards). */
export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
