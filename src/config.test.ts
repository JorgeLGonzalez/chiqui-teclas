import { describe, expect, it } from 'vitest';
import spec from '../SPEC.md?raw';
import { FALLING, HINT, LEVEL_UP, LEVELS, LOOK, MASHING, MODES, REWARDS, WEATHER, type Mode } from './config';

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

  it('has level 1’s time for a letter to fall the screen', () => {
    const [relaxed, challenge] = row('Time for a letter to fall the screen at level 1');
    expect(LEVELS.relaxed[0]?.fallSeconds).toBe(firstNumber(relaxed));
    expect(LEVELS.challenge[0]?.fallSeconds).toBe(firstNumber(challenge));
  });

  it('has level 1’s time between new letters', () => {
    const [relaxed, challenge] = row('Time between new letters at level 1');
    expect(LEVELS.relaxed[0]?.spawnGapSeconds).toBe(firstNumber(relaxed));
    expect(LEVELS.challenge[0]?.spawnGapSeconds).toBe(firstNumber(challenge));
  });

  it('has level 1’s most letters on screen', () => {
    const [relaxed, challenge] = row('Most letters on screen at level 1');
    expect(LEVELS.relaxed[0]?.maxLetters).toBe(firstNumber(relaxed));
    expect(LEVELS.challenge[0]?.maxLetters).toBe(firstNumber(challenge));
  });

  it('has the size of each level table and the step down after misses', () => {
    const [relaxed, challenge] = row('Levels');
    expect(LEVELS.relaxed).toHaveLength(capture(/table of (\d+) rows/, relaxed));
    expect(MODES.relaxed.stepDownAfterMisses).toBe(capture(/after (\d+) misses in a row/, relaxed));
    expect(LEVELS.challenge).toHaveLength(capture(/table of (\d+) rows/, challenge));
    expect(challenge).toMatch(/never drops$/);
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

  it('starts a game the spec’s number of levels below the best', () => {
    const starting = spec.split('\n').find((line) => line.startsWith('  - **Starting level:**')) ?? '';
    expect(LEVEL_UP.startBelowBest).toBe(capture(/each game starts (\d+) level below it/, starting));
  });

  it('caps the fastest fall at the spec’s seconds', () => {
    const falling = spec.split('\n').find((line) => line.startsWith('- **Falling:**')) ?? '';
    expect(FALLING.shortestFallSeconds).toBe(capture(/never takes less than (\d+(?:\.\d+)?) seconds/, falling));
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
    expect(REWARDS.hitsPerCheer).toBe(capture(/On every (\d+)th hit toward the next level/, cheer));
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

/** The cells of each row of the level table under `**<name>**` in the Levels section. */
function levelTable(name: string): string[][] {
  const levels = section('Levels');
  const start = levels.indexOf(`\n**${name}**\n`);
  expect(start, `the Levels section has a **${name}** table`).toBeGreaterThanOrEqual(0);
  const end = levels.indexOf('\n**', start + 1);
  return levels
    .slice(start, end === -1 ? undefined : end)
    .split('\n')
    .filter((line) => /^\| \d/.test(line))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
}

/** A Key lights cell: "at once" is 0, "never" is null, and "25% down" is 0.25. */
function keyLights(cell: string): number | null {
  if (cell === 'at once') return 0;
  if (cell === 'never') return null;
  return capture(/^(\d+)% down$/, cell) / 100;
}

describe('config matches the level tables in SPEC.md', () => {
  const tables: readonly [Mode, string][] = [
    ['relaxed', 'Relajado'],
    ['challenge', 'Reto'],
  ];

  it.each(tables)('has %s’s table row for row', (mode, name) => {
    const rows = levelTable(name);
    expect(rows).toHaveLength(LEVELS[mode].length);
    rows.forEach(([level = '', fall = '', gap = '', most = '', spread = '', lights = '', keys = ''], index) => {
      expect(firstNumber(level)).toBe(index + 1);
      expect(LEVELS[mode][index]).toEqual({
        fallSeconds: firstNumber(fall),
        spawnGapSeconds: firstNumber(gap),
        maxLetters: firstNumber(most),
        speedSpread: firstNumber(spread) / 100,
        hintLight: keyLights(lights),
        hintKeys: keys,
      });
    });
  });

  it('has the keyboard hint’s safety net', () => {
    const net = spec.split('\n').find((line) => line.startsWith('  - **The safety net:**')) ?? '';
    expect(HINT.helpAfterMisses).toBe(capture(/(\d+) misses in a row bring the help back/, net));
    expect(HINT.helpUntilHits).toBe(capture(/until (\d+) hits in a row/, net));
  });

  it('levels up every N hits, as the Levels section says', () => {
    expect(LEVEL_UP.hitsPerLevel).toBe(capture(/A level comes every (\d+) hits/, section('Levels')));
  });

  it('has more letter colors than the most letters any level allows', () => {
    const most = Math.max(...Object.values(LEVELS).flatMap((table) => table.map((row) => row.maxLetters)));
    expect(LOOK.letterColors.length).toBeGreaterThan(most);
  });

  it('keeps every speed spread from 0 up to 1', () => {
    for (const table of Object.values(LEVELS)) {
      for (const row of table) {
        expect(row.speedSpread).toBeGreaterThanOrEqual(0);
        expect(row.speedSpread).toBeLessThan(1);
      }
    }
  });
});
