import { describe, expect, it } from 'vitest';
import { LOOK, MODES, WEATHER, type Mode } from '../config';
import {
  SUNNY,
  sameView,
  skyColor,
  startWeather,
  weatherAfterHit,
  weatherAfterMiss,
  type Weather,
} from './weather';

function misses(mode: Mode, count: number, from: Weather = startWeather()): Weather {
  let weather = from;
  for (let i = 0; i < count; i += 1) weather = weatherAfterMiss(mode, weather);
  return weather;
}

function hits(mode: Mode, count: number, from: Weather): Weather {
  let weather = from;
  for (let i = 0; i < count; i += 1) weather = weatherAfterHit(mode, weather);
  return weather;
}

describe('weather', () => {
  it('starts sunny', () => {
    expect(startWeather()).toEqual({ clouds: 0, raining: false, hitStreak: 0 });
    expect(startWeather()).toBe(SUNNY);
  });

  it.each<Mode>(['relaxed', 'challenge'])('brings a cloud per miss in %s', (mode) => {
    expect(misses(mode, 1).clouds).toBe(1);
    expect(misses(mode, 2).clouds).toBe(2);
    expect(misses(mode, 3).clouds).toBe(3);
  });

  describe('Relajado', () => {
    it('stops at 3 clouds and never rains', () => {
      expect(WEATHER.relaxedMostClouds).toBe(3);
      for (const count of [3, 4, 10]) {
        expect(misses('relaxed', count)).toEqual({ clouds: 3, raining: false, hitStreak: 0 });
      }
    });

    it('blows the newest cloud away after 5 hits in a row', () => {
      const cloudy = misses('relaxed', 3);
      expect(hits('relaxed', 4, cloudy)).toMatchObject({ clouds: 3, hitStreak: 4 });
      expect(hits('relaxed', 5, cloudy)).toEqual({ clouds: 2, raining: false, hitStreak: 0 });
      expect(hits('relaxed', 10, cloudy).clouds).toBe(1);
      expect(hits('relaxed', 15, cloudy).clouds).toBe(0);
      expect(hits('relaxed', 25, cloudy).clouds).toBe(0);
    });

    it('starts the run of hits over at a miss', () => {
      const almost = hits('relaxed', 4, misses('relaxed', 2));
      const missed = weatherAfterMiss('relaxed', almost);
      expect(missed).toEqual({ clouds: 3, raining: false, hitStreak: 0 });
      expect(hits('relaxed', 4, missed).clouds).toBe(3);
      expect(hits('relaxed', 5, missed).clouds).toBe(2);
    });
  });

  describe('Reto', () => {
    it('10 hits in a row blow the newest cloud away, one at a time, down to sunny', () => {
      expect(WEATHER.retoHitsToClearCloud).toBe(10);
      const cloudy = misses('challenge', 2);
      expect(hits('challenge', 9, cloudy)).toEqual({ clouds: 2, raining: false, hitStreak: 9 });
      expect(hits('challenge', 10, cloudy)).toEqual({ clouds: 1, raining: false, hitStreak: 0 });
      expect(hits('challenge', 20, cloudy)).toEqual({ clouds: 0, raining: false, hitStreak: 0 });
      expect(hits('challenge', 30, cloudy)).toEqual({ clouds: 0, raining: false, hitStreak: 0 });
    });

    it('a miss breaks the run', () => {
      const almost = hits('challenge', 9, misses('challenge', 2));
      const broken = weatherAfterMiss('challenge', almost);
      expect(broken).toEqual({ clouds: 3, raining: false, hitStreak: 0 });
      expect(hits('challenge', 9, broken).clouds).toBe(3);
    });

    it('rains on the fifth cloud, when the lives run out', () => {
      expect(MODES.challenge.lives).toBe(5);
      expect(misses('challenge', 4)).toEqual({ clouds: 4, raining: false, hitStreak: 0 });
      expect(misses('challenge', 5)).toEqual({ clouds: 5, raining: true, hitStreak: 0 });
      expect(misses('challenge', 6)).toEqual({ clouds: 5, raining: true, hitStreak: 0 });
    });
  });

  it('compares only what is drawn', () => {
    const streaking: Weather = { clouds: 1, raining: false, hitStreak: 3 };
    expect(sameView({ clouds: 1, raining: false }, streaking)).toBe(true);
    expect(sameView({ clouds: 1, raining: false }, { clouds: 2, raining: false })).toBe(false);
    expect(sameView({ clouds: 5, raining: false }, { clouds: 5, raining: true })).toBe(false);
  });

  it('dims the sky with each cloud, to the darkest at its count', () => {
    expect(skyColor(0)).toBe(LOOK.sky);
    expect(skyColor(WEATHER.darkestAtClouds)).toBe(WEATHER.darkestSky);
    expect(skyColor(WEATHER.darkestAtClouds + 3)).toBe(WEATHER.darkestSky);
    const skies = [0, 1, 2, 3, 4, 5].map(skyColor);
    expect(new Set(skies).size).toBe(skies.length);
  });
});
