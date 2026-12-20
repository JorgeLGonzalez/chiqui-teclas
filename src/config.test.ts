import { describe, expect, it } from 'vitest';
import spec from '../SPEC.md?raw';
import { LEVEL_UP, MASHING, MODES, REWARDS, WEATHER } from './config';

/** The text of a `###` section of SPEC.md, up to the next heading. */
function section(heading: string): string {
  const start = spec.indexOf(`\n### ${heading}\n`);
  expect(start, `SPEC.md has a "### ${heading}" section`).toBeGreaterThanOrEqual(0);
  const end = spec.indexOf('\n#', start + 1);
  return spec.slice(start, end === -1 ? undefined : end);
}

/** The Modes table's rows, keyed by the first column, as [relaxed, challenge]. */
function modesTable(): Map<string, [string, string]> {
  const rows = section('Modes')
    .split('\n')
    .filter((line) => line.startsWith('|') && !line.startsWith('| ---'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  const table = new Map<string, [string, string]>();
  for (const [label, relaxed, challenge] of rows) {
    if (label !== undefined && relaxed !== undefined && challenge !== undefined) {
      table.set(label, [relaxed, challenge]);
    }
  }
  return table;
}

function row(label: string): [string, string] {
  const cells = modesTable().get(label);
  if (cells === undefined) {
    throw new Error(`The Modes table in SPEC.md has no "${label}" row`);
  }
  return cells;
}

/** The first number in a piece of spec text, such as 10 in "~10 s". */
function firstNumber(text: string): number {
  const match = /\d+(\.\d+)?/.exec(text);
  if (match === null) {
    throw new Error(`No number in "${text}"`);
  }
  return Number(match[0]);
}

function capture(pattern: RegExp, text: string): number {
  const match = pattern.exec(text);
  if (match?.[1] === undefined) {
    throw new Error(`SPEC.md no longer matches ${pattern}`);
  }
  return Number(match[1]);
}

describe('config matches the Modes table in SPEC.md', () => {
  it('has relaxed then challenge as the columns', () => {
    expect(row('Setting')).toEqual(['Relaxed (Relajado)', 'Challenge (Reto)']);
  });

  it('has the time for a letter to fall the screen', () => {
    const [relaxed, challenge] = row('Time for a letter to fall the screen');
    expect(MODES.relaxed.fallSeconds).toBe(firstNumber(relaxed));
    expect(MODES.challenge.fallSeconds).toBe(firstNumber(challenge));
  });

  it('has the time between new letters', () => {
    const [relaxed, challenge] = row('Time between new letters');
    expect(MODES.relaxed.spawnGapSeconds).toBe(firstNumber(relaxed));
    expect(MODES.challenge.spawnGapSeconds).toBe(firstNumber(challenge));
  });

  it('has the most letters on screen at the start', () => {
    const [relaxed, challenge] = row('Most letters on screen at the start');
    expect(MODES.relaxed.startingMaxLetters).toBe(firstNumber(relaxed));
    expect(MODES.challenge.startingMaxLetters).toBe(firstNumber(challenge));
  });

  it('has the highest level and the step down after misses', () => {
    const [relaxed, challenge] = row('Highest level');
    expect(MODES.relaxed.maxLevel).toBe(firstNumber(relaxed));
    expect(MODES.relaxed.stepDownAfterMisses).toBe(capture(/after (\d+) misses in a row/, relaxed));
    expect(challenge).toMatch(/^no limit/);
    expect(MODES.challenge.maxLevel).toBeNull();
    expect(MODES.challenge.stepDownAfterMisses).toBeNull();
  });

  it('has the lives', () => {
    const [relaxed, challenge] = row('Lives');
    expect(relaxed).toMatch(/^none/);
    expect(MODES.relaxed.lives).toBeNull();
    expect(MODES.challenge.lives).toBe(firstNumber(challenge));
  });
});

describe('config matches the level-up steps in SPEC.md', () => {
  // Empty if the bullet is gone, which makes every test below fail.
  const bullet = spec.split('\n').find((line) => line.startsWith('- **Leveling up:**')) ?? '';

  it('levels up every N hits', () => {
    expect(LEVEL_UP.hitsPerLevel).toBe(capture(/every (\d+) hits/, bullet));
  });

  it('speeds up the fall by the spec percentage', () => {
    const percent = capture(/fall speed goes up about (\d+)%/i, bullet);
    expect(LEVEL_UP.fallSpeed.multiplier).toBeCloseTo(1 + percent / 100);
  });

  it('shortens the time between letters by the spec percentage', () => {
    const percent = capture(/time between letters goes down about (\d+)%/i, bullet);
    expect(LEVEL_UP.spawnGap.multiplier).toBeCloseTo(1 - percent / 100);
  });

  it('adds letters on screen by the spec step', () => {
    expect(LEVEL_UP.lettersOnScreen.step).toBe(capture(/on screen goes up by (\d+)/, bullet));
  });

  it('steps relaxed back down after the spec number of misses', () => {
    expect(MODES.relaxed.stepDownAfterMisses).toBe(capture(/down a level after (\d+) misses in a row/, bullet));
  });
});

describe('config matches the weather in SPEC.md', () => {
  // Empty if the bullet is gone, which makes every test below fail.
  const relaxed = spec.split('\n').find((line) => line.startsWith('- **Relajado:** clouds')) ?? '';

  it('stops Relajado’s clouds at the spec count', () => {
    expect(WEATHER.relaxedMostClouds).toBe(capture(/clouds stop at (\d+)/, relaxed));
  });

  it('clears a cloud after the spec run of hits', () => {
    expect(WEATHER.hitsToClearCloud).toBe(capture(/A run of (\d+) hits in a row/, relaxed));
  });

  it('has a spot and a color for every cloud Reto can have', () => {
    const lives = MODES.challenge.lives ?? 0;
    expect(WEATHER.cloudSpots.length).toBeGreaterThanOrEqual(lives);
    expect(WEATHER.cloudColors.length).toBeGreaterThanOrEqual(lives);
    expect(WEATHER.darkestAtClouds).toBe(lives);
  });
});

describe('config matches the cheer in SPEC.md', () => {
  it('cheers on the spec’s every nth hit', () => {
    const cheer = section('Cheer every 10 hits');
    expect(REWARDS.hitsPerCheer).toBe(capture(/On every (\d+)th hit of a game/, cheer));
    expect(REWARDS.hitsPerCheer).toBe(capture(/^\n### Cheer every (\d+) hits/, cheer));
  });

  it('shows the banner for about the spec’s 1.5 seconds', () => {
    const cheer = section('Cheer every 10 hits');
    expect(REWARDS.bannerMs / 1000).toBe(capture(/for about (\d+(?:\.\d+)?) seconds/, cheer));
  });
});

describe('config matches key mashing in SPEC.md', () => {
  // Empty if the bullets are gone, which makes every test below fail.
  const lines = spec.split('\n');
  const mashing = lines.find((line) => line.startsWith('- **Key mashing:**')) ?? '';
  const calmDown = lines.find((line) => line.includes('Mashing starts a **calm down**')) ?? '';

  it('calls the spec’s wrong keys in a second mashing', () => {
    expect(MASHING.wrongKeys).toBe(capture(/when (\d+) wrong keys come/, mashing));
    expect(MASHING.wrongKeysSeconds).toBe(capture(/wrong keys come within (\d+(?:\.\d+)?) second/, mashing));
  });

  it('calls the spec’s fast keys mashing', () => {
    expect(MASHING.fastKeys).toBe(capture(/or any (\d+) keys within/, mashing));
    expect(MASHING.fastKeysSeconds).toBe(capture(/keys within (\d+(?:\.\d+)?) seconds/, mashing));
  });

  it('calms down for the spec’s seconds', () => {
    expect(MASHING.calmDownSeconds).toBe(capture(/calm down\*\* of (\d+) seconds/, calmDown));
  });
});

describe('level-up caps', () => {
  it('sit beyond each mode’s starting values, so leveling up can change them', () => {
    for (const mode of Object.values(MODES)) {
      expect(LEVEL_UP.fallSpeed.shortestFallSeconds).toBeLessThan(mode.fallSeconds);
      expect(LEVEL_UP.spawnGap.shortestSeconds).toBeLessThan(mode.spawnGapSeconds);
      expect(LEVEL_UP.lettersOnScreen.most).toBeGreaterThan(mode.startingMaxLetters);
    }
  });
});
