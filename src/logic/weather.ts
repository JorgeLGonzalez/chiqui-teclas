/**
 * The weather: misses bring clouds, and the sky dims (SPEC: Rewards,
 * Weather). Pure: each function returns a new state. The play scene's
 * `Round` keeps one and reports each change; the scene draws it.
 *
 * - A game starts sunny.
 * - Each miss brings a cloud. Relajado stops at `WEATHER.relaxedMostClouds`,
 *   and `WEATHER.hitsToClearCloud` hits in a row (no miss between; wrong
 *   keys don't count either way) blow the newest cloud away.
 * - In Reto the clouds are the lives lost, and it rains once they reach the
 *   mode's lives. `WEATHER.retoHitsToClearCloud` hits in a row blow the
 *   newest cloud away, and the round gives its life back.
 */
import { LOOK, MODES, WEATHER, type Mode } from '../config';
import { mixColors } from './color';

export interface Weather {
  readonly clouds: number;
  readonly raining: boolean;
  /** Hits since the last miss or the last cloud blown away. */
  readonly hitStreak: number;
}

/** What the scene draws and the bus carries: the weather without its hit count. */
export interface WeatherView {
  readonly clouds: number;
  readonly raining: boolean;
}

export const SUNNY: Weather = { clouds: 0, raining: false, hitStreak: 0 };

/** The weather at the start of a game: sunny. */
export function startWeather(): Weather {
  return SUNNY;
}

/** A miss: one more cloud, up to Relajado's limit; in Reto, rain once the clouds match the lives. */
export function weatherAfterMiss(mode: Mode, weather: Weather): Weather {
  const { lives } = MODES[mode];
  const most = lives ?? WEATHER.relaxedMostClouds;
  const clouds = Math.min(weather.clouds + 1, most);
  return { clouds, raining: lives !== null && clouds >= lives, hitStreak: 0 };
}

/** A hit: a run of hits blows the newest cloud away, a longer run in Reto, where it's a life lost. */
export function weatherAfterHit(mode: Mode, weather: Weather): Weather {
  const run = MODES[mode].lives === null ? WEATHER.hitsToClearCloud : WEATHER.retoHitsToClearCloud;
  const hitStreak = weather.hitStreak + 1;
  if (hitStreak < run) {
    return { ...weather, hitStreak };
  }
  return { clouds: Math.max(weather.clouds - 1, 0), raining: false, hitStreak: 0 };
}

/** Whether the scene would draw these two the same. */
export function sameView(a: WeatherView, b: WeatherView): boolean {
  return a.clouds === b.clouds && a.raining === b.raining;
}

/** The sky's color under this many clouds: dimmer toward `WEATHER.darkestSky` with each one. */
export function skyColor(clouds: number): string {
  return mixColors(LOOK.sky, WEATHER.darkestSky, clouds / WEATHER.darkestAtClouds);
}

/** Where the sun sits: its center and radius, in the unit of the size given. */
export interface SunPlace {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/**
 * The sun's center and radius on a screen `width` by `height`, near the
 * top-right corner, with its glow clear of tap mode's pause button. `cssPixel`
 * is one CSS pixel in the unit used (the device's pixel ratio for device pixels).
 */
export function sunPlace(width: number, height: number, cssPixel = 1): SunPlace {
  const shorter = Math.min(width, height);
  const { sun } = WEATHER;
  const radius = sun.radiusOfShorterSide * shorter;
  const fromRight = Math.max(sun.fromRight * shorter, sun.clearOfRightCss * cssPixel + sun.glowScale * radius);
  return { x: width - fromRight, y: sun.fromTop * shorter, radius };
}
