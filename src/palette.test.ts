import { describe, expect, it } from 'vitest';
import { CELEBRATION, GARDEN, KEYBOARD_HINT_KEYS, LOOK, REWARDS, WEATHER } from './config';
import { contrastRatio, mixColors } from './logic/color';
import { skyColor } from './logic/weather';

/**
 * The palette's contrast (SPEC: Mechanics, Look; Rewards, Weather). A letter
 * reads on the sky by its dark outline, so the outline must stand out from
 * every sky the weather makes, from sunny to the darkest, and every letter
 * color must stand out from the outline. 3:1 is WCAG's floor for large text
 * and for the parts of a graphic needed to make it out.
 */
const LEAST_CONTRAST = 3;

/** Every sky the weather settles on, and the colors in between as the sky changes. */
const skies = [
  ...Array.from({ length: WEATHER.darkestAtClouds + 1 }, (_, clouds) => skyColor(clouds)),
  ...Array.from({ length: 21 }, (_, i) => mixColors(LOOK.sky, WEATHER.darkestSky, i / 20)),
];

describe('palette contrast', () => {
  it('covers the sunny sky and the darkest one', () => {
    expect(skies).toContain(LOOK.sky);
    expect(skies).toContain(WEATHER.darkestSky);
  });

  it.each(skies)('keeps the letters’ outline clear on the sky %s', (sky) => {
    expect(contrastRatio(LOOK.outline, sky)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
  });

  it.each(LOOK.letterColors)('keeps the letter color %s clear inside its outline', (color) => {
    expect(contrastRatio(color, LOOK.outline)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
  });

  it('keeps the held letters clear at the fireworks’ dusk, by their own colors', () => {
    const { duskColor, duskAlpha } = CELEBRATION.shows.fireworks;
    for (const sky of [LOOK.sky, WEATHER.darkestSky]) {
      for (const color of LOOK.letterColors) {
        expect(contrastRatio(color, mixColors(sky, duskColor, duskAlpha)), color).toBeGreaterThanOrEqual(LEAST_CONTRAST);
      }
    }
  });

  it.each(REWARDS.shows.rainbow.colors)('keeps the letters’ outline clear on the rainbow’s %s', (color) => {
    for (const sky of [LOOK.sky, WEATHER.darkestSky]) {
      const band = mixColors(sky, color, REWARDS.shows.rainbow.alpha);
      expect(contrastRatio(LOOK.outline, band)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    }
  });

  it('keeps the keys clear on the soil, their labels clear on them, and the lit key’s ring clear on the soil', () => {
    const { fill, label, ring } = KEYBOARD_HINT_KEYS;
    expect(contrastRatio(fill, GARDEN.soilColor)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    expect(contrastRatio(label, fill)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
    expect(contrastRatio(ring, GARDEN.soilColor)).toBeGreaterThanOrEqual(LEAST_CONTRAST);
  });
});
