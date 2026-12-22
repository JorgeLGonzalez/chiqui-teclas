import { describe, expect, it } from 'vitest';
import { CLOCK, IDLE, LEVEL_UP, LOOK, MASHING, MODES, type Mode } from '../config';
import { difficulty } from './difficulty';
import type { Letter } from './letters';
import { createRandom, type Random } from './random';
import { CHEER_PHRASES, FANCY_EFFECTS, rewardAfterHit, rewardsRandom, startRewards } from './rewards';
import { Round, type RoundEvent } from './round';

const WIDTH = 0.1;
const VOWELS: readonly Letter[] = ['A', 'E', 'I', 'O', 'U'];

function round(
  mode: Mode = 'challenge',
  letters: readonly Letter[] = VOWELS,
  seed = 1,
  rewards: Random = rewardsRandom(seed),
  startLevel = 1,
): Round {
  return new Round(createRandom(seed), mode, letters, rewards, { startLevel });
}

/** Steps on the fixed clock for `seconds`, collecting every event. */
function run(r: Round, seconds: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += CLOCK.stepSeconds) {
    events.push(...r.step(CLOCK.stepSeconds, WIDTH));
  }
  return events;
}

/**
 * Like `run`, with a wrong key ('Z', not in the vowels) every 2 seconds: someone
 * is at the keys, so the letters that fall are her misses, and nobody playing
 * never comes.
 */
function runPresent(r: Round, seconds: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  const every = Math.round(2 / CLOCK.stepSeconds);
  for (let i = 0; i * CLOCK.stepSeconds < seconds; i += 1) {
    events.push(...r.step(CLOCK.stepSeconds, WIDTH));
    if (i % every === 0) events.push(...r.type('Z'));
  }
  return events;
}

function types(events: readonly RoundEvent[]): string[] {
  return events.map((e) => e.type);
}

/** Types the lowest letter, if any. */
function typeLowest(r: Round): RoundEvent[] {
  const lowest = [...r.letters].sort((a, b) => b.y - a.y)[0];
  return lowest === undefined ? [] : r.type(lowest.letter);
}

describe('Round', () => {
  it('needs a letter set', () => {
    expect(() => round('relaxed', [])).toThrow(RangeError);
  });

  it('spawns the first letter on the first step, at the top', () => {
    const r = round();
    const events = r.step(CLOCK.stepSeconds, WIDTH);
    expect(types(events)).toEqual(['spawned', 'targetChanged']);
    expect(r.letters).toHaveLength(1);
    const [letter] = r.letters;
    expect(VOWELS).toContain(letter?.letter);
    expect(letter?.y).toBe(0);
    // Level 1 lights the key at once.
    expect(events[1]).toEqual({ type: 'targetChanged', letter: letter?.letter, color: letter?.color, lit: true, help: false });
  });

  it('keeps positions as fractions of the play area', () => {
    const r = round();
    run(r, 2);
    for (const letter of r.letters) {
      expect(letter.x).toBeGreaterThanOrEqual(WIDTH / 2);
      expect(letter.x).toBeLessThanOrEqual(1 - WIDTH / 2);
      expect(letter.y).toBeGreaterThanOrEqual(0);
      expect(letter.y).toBeLessThan(1);
    }
  });

  it('waits the level’s gap between letters, up to the most on screen', () => {
    const r = round('challenge');
    const level = difficulty('challenge', 1);
    const spawns = run(r, level.spawnGapSeconds * 3).filter((e) => e.type === 'spawned');
    expect(spawns).toHaveLength(level.maxLetters);
    expect(r.letters).toHaveLength(level.maxLetters);
  });

  it('never has the same letter on screen twice', () => {
    const r = round('challenge', ['A', 'B']);
    run(r, 5);
    const letters = r.letters.map((l) => l.letter);
    expect(new Set(letters).size).toBe(letters.length);
  });

  it('replays exactly from the same seed', () => {
    const a = round('challenge', VOWELS, 42);
    const b = round('challenge', VOWELS, 42);
    expect(run(a, 20)).toEqual(run(b, 20));
  });

  it('names a new target for each letter that comes, with its color, even the same letter again', () => {
    const r = round('relaxed', ['A']);
    const events = run(r, 60);
    const spawned = events.filter((e) => e.type === 'spawned');
    // Each letter falls untouched, so the hint's help comes and goes too; only new letters are checked here.
    const targets = events.flatMap((e) =>
      e.type === 'targetChanged' && e.letter !== null ? [{ letter: e.letter, color: e.color, lit: e.lit }] : [],
    );
    expect(spawned.length).toBeGreaterThan(2);
    expect(targets).toEqual(spawned.map((e) => ({ letter: 'A', color: e.letter.color, lit: true })));
  });

  describe('the keyboard hint', () => {
    /** Steps until a letter is on screen, then returns its target event's `lit` at each step until it lands. */
    function litWhileFalling(r: Round): { y: number; lit: boolean }[] {
      const seen: { y: number; lit: boolean }[] = [];
      let lit = false;
      for (let t = 0; t < 20 && seen.length < 400; t += CLOCK.stepSeconds) {
        for (const e of r.step(CLOCK.stepSeconds, WIDTH)) {
          if (e.type === 'targetChanged') lit = e.lit;
          if (e.type === 'miss') return seen;
        }
        const lowest = [...r.letters].sort((a, b) => b.y - a.y)[0];
        if (lowest !== undefined) seen.push({ y: lowest.y, lit });
      }
      return seen;
    }

    it('lights the key only once the letter is past the level’s line', () => {
      // Reto level 4 lights at three quarters of the way down.
      const seen = litWhileFalling(round('challenge', ['A'], 1, rewardsRandom(1), 4));
      expect(seen.some((s) => s.lit)).toBe(true);
      for (const s of seen) expect(s.lit).toBe(s.y >= 0.75);
    });

    it('never lights it at a level with no lighting', () => {
      const seen = litWhileFalling(round('challenge', ['A'], 1, rewardsRandom(1), 5));
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((s) => !s.lit)).toBe(true);
    });

    it('lights it at once at every level with "Always lit"', () => {
      const r = new Round(createRandom(1), 'challenge', ['A'], rewardsRandom(1), { startLevel: 5, hintFades: false });
      const seen = litWhileFalling(r);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((s) => s.lit)).toBe(true);
    });

    it('helps after 2 misses in a row, lighting at once, and stops after 3 hits in a row', () => {
      // Relajado level 6, which never lights the key on its own.
      const r = round('relaxed', VOWELS, 1, rewardsRandom(1), 6);
      const events: RoundEvent[] = [];
      for (let t = 0; t < 60 && events.filter((e) => e.type === 'miss').length < 2; t += CLOCK.stepSeconds) {
        events.push(...r.step(CLOCK.stepSeconds, WIDTH));
      }
      // The help comes on with the second miss, not before, and the lowest letter's key lights at once.
      const secondMiss = events.map((e) => e.type).lastIndexOf('miss');
      const helped = events.findIndex((e) => e.type === 'targetChanged' && e.help);
      expect(helped).toBeGreaterThan(secondMiss);
      const lowest = [...r.letters].sort((a, b) => b.y - a.y)[0];
      const target = events.filter((e) => e.type === 'targetChanged').at(-1);
      expect(target).toMatchObject({ letter: lowest?.letter ?? null, lit: lowest !== undefined, help: true });
      // Three hits in a row end the help.
      const after: RoundEvent[] = [];
      for (let t = 0; t < 60 && r.hits < 3; t += CLOCK.stepSeconds) {
        after.push(...r.step(CLOCK.stepSeconds, WIDTH), ...typeLowest(r));
      }
      expect(r.hits).toBe(3);
      // At level 6, each scores 6.
      expect(r.progress.score).toBe(18);
      const last = after.filter((e) => e.type === 'targetChanged').at(-1);
      expect(last).toMatchObject({ help: false });
    });
  });

  describe('typing', () => {
    it('a hit scores its level: +3 at level 3, and the level-up hit scores the level it leaves', () => {
      const r = round('relaxed', VOWELS, 1, rewardsRandom(1), 3);
      const hits: RoundEvent[] = [];
      while (r.hits < LEVEL_UP.hitsPerLevel + 1) {
        run(r, CLOCK.stepSeconds);
        hits.push(...typeLowest(r).filter((e) => e.type === 'hit'));
      }
      const points = hits.map((e) => (e.type === 'hit' ? e.points : null));
      expect(points.slice(0, LEVEL_UP.hitsPerLevel)).toEqual(Array.from({ length: LEVEL_UP.hitsPerLevel }, () => 3));
      expect(points.at(-1)).toBe(4);
      expect(r.progress.score).toBe(3 * LEVEL_UP.hitsPerLevel + 4);
      expect(hits.at(-1)).toMatchObject({ score: r.progress.score });
    });

    it('a letter on screen is a hit: +1, gone, and a new target', () => {
      const r = round();
      run(r, CLOCK.stepSeconds);
      const [letter] = r.letters;
      if (letter === undefined) throw new Error('no letter');
      const events = r.type(letter.letter);
      // Whether it's fancy is the rewards' own first draw for this seed.
      const { fancy } = rewardAfterHit(startRewards(), rewardsRandom(1), false);
      expect(events).toEqual([
        { type: 'hit', letter, score: 1, points: 1, towardLevel: 1, fancy },
        { type: 'targetChanged', letter: null, color: null, lit: false, help: false },
      ]);
      expect(r.letters).toEqual([]);
      expect(r.progress.score).toBe(1);
    });

    it('a letter not on screen is a wrong key with no penalty', () => {
      const r = round('challenge', ['A']);
      run(r, CLOCK.stepSeconds);
      expect(r.type('B')).toEqual([{ type: 'wrongKey', key: 'B' }]);
      expect(r.letters).toHaveLength(1);
      expect(r.progress).toMatchObject({ score: 0, lives: MODES.challenge.lives });
    });

    it('levels up every 50 hits, saying the mode', () => {
      const r = round('challenge');
      const events: RoundEvent[] = [];
      while (r.hits < LEVEL_UP.hitsPerLevel) {
        run(r, CLOCK.stepSeconds);
        events.push(...typeLowest(r));
      }
      expect(events.filter((e) => e.type === 'levelUp')).toMatchObject([{ type: 'levelUp', mode: 'challenge', level: 2 }]);
    });

    it('can start at a higher level, and levels up from there', () => {
      const r = round('relaxed', VOWELS, 1, rewardsRandom(1), 4);
      expect(r.progress.level).toBe(4);
      const events: RoundEvent[] = [];
      while (r.hits < LEVEL_UP.hitsPerLevel) {
        run(r, CLOCK.stepSeconds);
        events.push(...typeLowest(r));
      }
      expect(events.filter((e) => e.type === 'levelUp')).toMatchObject([{ type: 'levelUp', mode: 'relaxed', level: 5 }]);
    });
  });

  describe('the level-up celebration', () => {
    /** Catches the lowest letter as each comes until the level-up; returns the round, its letters then and the time. */
    function toLevelUp() {
      const r = round('challenge');
      while (r.hits < LEVEL_UP.hitsPerLevel) {
        run(r, CLOCK.stepSeconds);
        typeLowest(r);
      }
      return r;
    }

    it('holds the letters, ignores keys, and counts no one gone, until celebrationOver', () => {
      const r = toLevelUp();
      expect(r.celebrating).toBe(true);
      // A letter on screen to watch hold still (the debug hook's spawn works during it).
      const free = VOWELS.find((v) => !r.letters.some((l) => l.letter === v)) ?? 'A';
      r.spawn(free, WIDTH, 0.5);
      const held = r.letters.map((l) => ({ ...l }));
      expect(held.length).toBeGreaterThan(0);

      // Almost all of it: nothing moves, nothing spawns, and a key does nothing (not even a wrong key).
      const during = run(r, LEVEL_UP.celebrationSeconds - 0.1);
      expect(during).toEqual([]);
      expect(r.letters).toEqual(held);
      expect(r.type(held[0]?.letter ?? 'A')).toEqual([]);
      expect(r.type('Z')).toEqual([]);
      expect(r.progress.score).toBe(LEVEL_UP.hitsPerLevel);

      // Then it ends, the letters fall again, and keys work.
      const after = run(r, 0.2);
      expect(types(after)[0]).toBe('celebrationOver');
      expect(types(after).filter((t) => t === 'celebrationOver')).toHaveLength(1);
      expect(r.celebrating).toBe(false);
      expect((r.letters[0]?.y ?? 0) > (held[0]?.y ?? 0)).toBe(true);
      expect(types(typeLowest(r))).toContain('hit');
    });

    it('doesn’t count toward nobody playing', () => {
      const r = toLevelUp();
      const events = run(r, LEVEL_UP.celebrationSeconds + 0.1);
      expect(types(events)).not.toContain('idle');
    });

    it('doesn’t come with a level drop', () => {
      const r = round('relaxed', VOWELS, 1, rewardsRandom(1), 3);
      let misses = 0;
      for (let t = 0; t < 120 && misses < 3; t += CLOCK.stepSeconds) {
        const events = r.step(CLOCK.stepSeconds, WIDTH);
        misses += events.filter((e) => e.type === 'miss').length;
        if (events.some((e) => e.type === 'idle')) r.playerSeen();
      }
      expect(r.progress.level).toBe(2);
      expect(r.celebrating).toBe(false);
    });
  });

  describe('cheers', () => {
    /** Types the lowest letter as each comes, until `hits` hits; returns every event. */
    function catchUntil(r: Round, hits: number): RoundEvent[] {
      const events: RoundEvent[] = [];
      while (r.hits < hits) {
        run(r, CLOCK.stepSeconds);
        events.push(...typeLowest(r));
      }
      return events;
    }

    it('cheers on hits 10, 20 and 30, right after the hit', () => {
      const r = round('relaxed');
      const events = catchUntil(r, 30);
      const cheers = events.flatMap((e) => (e.type === 'cheer' ? [e] : []));
      expect(cheers.map((c) => c.hits)).toEqual([10, 20, 30]);
      for (const cheer of cheers) {
        expect(CHEER_PHRASES).toContain(cheer.phrase);
        const at = events.indexOf(cheer);
        // Its hit is just before it, or just before the level-up that comes with it.
        const hitAt = types(events.slice(0, at)).lastIndexOf('hit');
        const hit = events[hitAt];
        expect(hit?.type === 'hit' && hit.score).toBe(cheer.hits);
        expect(hit?.type === 'hit' && hit.letter).toEqual(cheer.letter);
        expect(types(events.slice(hitAt + 1, at)).every((t) => t === 'levelUp')).toBe(true);
      }
      expect(cheers[1]?.phrase).not.toBe(cheers[0]?.phrase);
      expect(cheers[2]?.phrase).not.toBe(cheers[1]?.phrase);
    });

    it('comes with the level-up when its hit also levels up: hit, levelUp, cheer', () => {
      const events = catchUntil(round('challenge'), LEVEL_UP.hitsPerLevel);
      const tail = types(events).filter((t) => t === 'hit' || t === 'levelUp' || t === 'cheer');
      expect(tail.slice(-3)).toEqual(['hit', 'levelUp', 'cheer']);
    });

    it('counts the hits toward the next level, as the progress bar does: a level drop starts them over', () => {
      const r = round('relaxed');
      catchUntil(r, LEVEL_UP.hitsPerLevel + 3);
      expect(r.progress.level).toBe(2);
      // Three misses in a row drop the level, and the hits toward the next one start over.
      const missed = run(r, 60);
      expect(missed.filter((e) => e.type === 'miss').length).toBeGreaterThanOrEqual(3);
      expect(r.progress.level).toBe(1);
      // So the next cheer is 10 hits after the drop (game hit 63), not at game hit 60.
      const events = catchUntil(r, LEVEL_UP.hitsPerLevel + 13);
      expect(events.flatMap((e) => (e.type === 'cheer' ? [e.hits] : []))).toEqual([LEVEL_UP.hitsPerLevel + 13]);
      expect(events.flatMap((e) => (e.type === 'hit' ? [e.towardLevel] : []))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(events.filter((e) => e.type === 'levelUp')).toEqual([]);
    });

    it('cheers on the level-up hit, whose hits toward the level go back to 0', () => {
      const r = round('relaxed');
      const events = catchUntil(r, LEVEL_UP.hitsPerLevel);
      const last = events.filter((e) => e.type === 'hit').at(-1);
      expect(last).toMatchObject({ score: LEVEL_UP.hitsPerLevel, towardLevel: 0 });
      expect(events.flatMap((e) => (e.type === 'cheer' ? [e.hits] : []))).toEqual([10, 20, 30, 40, 50]);
      expect(events.flatMap((e) => (e.type === 'cheer' ? [e.show] : []))).toEqual([null, 'rainbow', 'parrots', 'dance', null]);
    });

    it('doesn’t change which letters fall: the rewards draw from their own stream', () => {
      /** The letters spawned while catching the first 35. */
      const spawned = (rewards: Random) => {
        const r = round('relaxed', VOWELS, 9, rewards);
        return catchUntil(r, 35).flatMap((e) => (e.type === 'spawned' ? [`${e.letter.letter}${e.letter.x}`] : []));
      };
      expect(spawned(rewardsRandom(9))).toEqual(spawned(rewardsRandom(123)));
    });

    it('replays the same phrases from the same seed', () => {
      const phrases = () =>
        catchUntil(round('relaxed', VOWELS, 4), 50).flatMap((e) => (e.type === 'cheer' ? [e.phrase] : []));
      expect(phrases()).toEqual(phrases());
    });
  });

  describe('fancy hits', () => {
    /** Each hit's fancy effect (or null), in order, while catching the first `hits`. */
    function fancies(r: Round, hits: number): ({ fancy: string | null; cheer: boolean })[] {
      const out: { fancy: string | null; cheer: boolean }[] = [];
      while (r.hits < hits) {
        run(r, CLOCK.stepSeconds);
        for (const event of typeLowest(r)) {
          if (event.type === 'hit') out.push({ fancy: event.fancy, cheer: false });
          const last = out.at(-1);
          if (event.type === 'cheer' && last !== undefined) out[out.length - 1] = { ...last, cheer: true };
        }
      }
      return out;
    }

    it('come now and then, never two in a row and never on a cheer’s hit', () => {
      const hits = fancies(round('relaxed', VOWELS, 5), 120);
      expect(hits).toHaveLength(120);
      const fancy = hits.filter((h) => h.fancy !== null);
      expect(fancy.length).toBeGreaterThan(5);
      for (const h of fancy) expect(FANCY_EFFECTS).toContain(h.fancy);
      hits.forEach((h, i) => {
        if (h.cheer) expect(h.fancy).toBeNull();
        if (i > 0 && hits[i - 1]?.fancy !== null) expect(h.fancy).toBeNull();
      });
    });

    it('replay from the same seed', () => {
      const effects = () => fancies(round('relaxed', VOWELS, 8), 40).map((h) => h.fancy);
      expect(effects()).toEqual(effects());
    });
  });

  describe('misses', () => {
    it('a letter that reaches the bottom is a miss and costs a life in Reto', () => {
      const r = round('challenge');
      const misses = run(r, (1 / difficulty('challenge', 1).fallSpeed) * 1.25).filter((e) => e.type === 'miss');
      expect(misses.length).toBeGreaterThan(0);
      expect(misses[0]).toMatchObject({ lives: (MODES.challenge.lives ?? 0) - 1, level: 1 });
    });

    it('Reto ends after 5 misses, and nothing happens after', () => {
      const r = round('challenge');
      const events = runPresent(r, 60);
      expect(types(events)).not.toContain('idle');
      expect(events.filter((e) => e.type === 'miss')).toHaveLength(5);
      const over = events.filter((e) => e.type === 'gameOver');
      expect(over).toEqual([{ type: 'gameOver', mode: 'challenge', score: 0 }]);
      expect(r.over).toBe(true);
      expect(r.letters).toEqual([]);
      // Misses in a row brought the hint's help on.
      expect(events.at(-1)).toEqual({ type: 'targetChanged', letter: null, color: null, lit: false, help: true });
      expect(r.step(1, WIDTH)).toEqual([]);
      expect(r.type('A')).toEqual([]);
    });

    it('Relajado never ends', () => {
      const r = round('relaxed');
      const events = run(r, 120);
      expect(events.filter((e) => e.type === 'miss').length).toBeGreaterThan(5);
      expect(types(events)).not.toContain('gameOver');
      expect(r.progress.lives).toBeNull();
    });
  });

  describe('weather', () => {
    const weatherEvents = (events: readonly RoundEvent[]) => events.filter((e) => e.type === 'weather');

    it('starts sunny', () => {
      expect(round('challenge').weather).toEqual({ clouds: 0, raining: false });
      expect(round('relaxed').weather).toEqual({ clouds: 0, raining: false });
    });

    it('Reto: a cloud per miss, rain on the fifth, before the game over', () => {
      const r = round('challenge');
      const events = runPresent(r, 60);
      expect(weatherEvents(events)).toEqual([
        { type: 'weather', clouds: 1, raining: false },
        { type: 'weather', clouds: 2, raining: false },
        { type: 'weather', clouds: 3, raining: false },
        { type: 'weather', clouds: 4, raining: false },
        { type: 'weather', clouds: 5, raining: true },
      ]);
      // Each comes right after its miss, and the last before the game over.
      const order = types(events).filter((t) => t === 'miss' || t === 'weather' || t === 'gameOver');
      expect(order).toEqual([...Array.from({ length: 5 }, () => ['miss', 'weather']).flat(), 'gameOver']);
      expect(r.weather).toEqual({ clouds: 5, raining: true });
    });

    it('Relajado: stops at 3, and 5 hits in a row blow the newest cloud away', () => {
      const r = round('relaxed');
      const missed = run(r, 60);
      expect(weatherEvents(missed).map((e) => e.type === 'weather' && e.clouds)).toEqual([1, 2, 3]);
      expect(r.weather).toEqual({ clouds: 3, raining: false });

      const caught: RoundEvent[] = [];
      while (r.hits < 5) {
        run(r, CLOCK.stepSeconds);
        caught.push(...typeLowest(r));
      }
      expect(types(caught).filter((t) => t === 'miss')).toEqual([]);
      expect(weatherEvents(caught)).toEqual([{ type: 'weather', clouds: 2, raining: false }]);
      expect(r.weather).toEqual({ clouds: 2, raining: false });
    });

    it('Reto: 10 hits in a row blow a cloud away and give its life back, up to the 5 she started with', () => {
      const r = round('challenge');
      while ((r.progress.lives ?? 0) > 3) runPresent(r, CLOCK.stepSeconds * 10);
      expect(r.weather).toEqual({ clouds: 2, raining: false });

      /** Catches `count` letters in a row, collecting every event. */
      const catchRun = (count: number) => {
        const events: RoundEvent[] = [];
        const until = r.hits + count;
        while (r.hits < until) {
          events.push(...r.step(CLOCK.stepSeconds, WIDTH), ...typeLowest(r));
        }
        expect(types(events)).not.toContain('miss');
        return events;
      };

      const nine = catchRun(9);
      expect(types(nine)).not.toContain('healed');
      const tenth = catchRun(1);
      expect(tenth.filter((e) => e.type === 'weather' || e.type === 'healed')).toEqual([
        { type: 'weather', clouds: 1, raining: false },
        { type: 'healed', lives: 4 },
      ]);
      expect(r.progress.lives).toBe(4);
      expect(types(catchRun(10))).toContain('healed');
      expect(r.progress.lives).toBe(MODES.challenge.lives);
      expect(r.weather).toEqual({ clouds: 0, raining: false });
      // Sunny with every life: nothing more to give back.
      expect(types(catchRun(10))).not.toContain('healed');
      expect(r.progress.lives).toBe(MODES.challenge.lives);
    });

    it('a hit in a sunny Relajado changes no weather', () => {
      const r = round('relaxed');
      run(r, CLOCK.stepSeconds);
      expect(types(typeLowest(r))).not.toContain('weather');
    });
  });

  describe('key mashing', () => {
    /** Steps exactly `steps` fixed steps, collecting every event. */
    function steps(r: Round, count: number): RoundEvent[] {
      const events: RoundEvent[] = [];
      for (let i = 0; i < count; i += 1) events.push(...r.step(CLOCK.stepSeconds, WIDTH));
      return events;
    }
    const calmSteps = Math.round(MASHING.calmDownSeconds / CLOCK.stepSeconds);
    /** A round with A, E and I on screen, and no regular spawns for a while (seed 3). */
    function withLetters(): Round {
      const r = round('relaxed', VOWELS, 3);
      r.spawn('A', WIDTH, 0.1);
      r.spawn('E', WIDTH, 0.5);
      r.spawn('I', WIDTH, 0.9);
      return r;
    }

    it('4 wrong keys within a second start a calm down, on the 4th, which does nothing else', () => {
      const r = withLetters();
      const events: RoundEvent[] = [];
      for (let i = 0; i < 4; i += 1) {
        events.push(...r.type('B'));
        events.push(...steps(r, 15));
      }
      expect(types(events).filter((t) => t === 'wrongKey' || t === 'calmDown')).toEqual([
        'wrongKey',
        'wrongKey',
        'wrongKey',
        'calmDown',
      ]);
      expect(r.calming).toBe(true);
    });

    it('3 keys within 0.1 seconds start a calm down: the 3rd catches nothing, and a hit just before still counts', () => {
      const r = withLetters();
      const first = r.type('A');
      steps(r, 2);
      const second = r.type('B');
      steps(r, 2);
      const third = r.type('E');
      expect(types(first)).toContain('hit');
      expect(types(second)).toEqual(['wrongKey']);
      expect(third).toEqual([{ type: 'calmDown' }]);
      expect(r.progress.score).toBe(1);
      expect(r.letters.map((l) => l.letter)).toEqual(['E', 'I']);
    });

    it('a hand flat on the keys (3 at the same moment) starts one too', () => {
      const r = withLetters();
      expect([...r.type('A'), ...r.type('E'), ...r.type('I')].map((e) => e.type)).toEqual([
        'hit',
        'targetChanged',
        'hit',
        'targetChanged',
        'calmDown',
      ]);
      expect(r.letters.map((l) => l.letter)).toEqual(['I']);
    });

    it('lets ordinary typing go: a key every 0.2 seconds, half of them wrong', () => {
      const r = round('relaxed', VOWELS, 3);
      const events: RoundEvent[] = [];
      for (let i = 0; i < 40; i += 1) {
        events.push(...steps(r, 12));
        events.push(...(i % 2 === 0 ? r.type('Z') : typeLowest(r)));
      }
      expect(types(events)).not.toContain('calmDown');
      expect(r.progress.score).toBeGreaterThan(0);
    });

    it('during a calm down, keys do nothing and don’t make it longer; it ends after 2 seconds', () => {
      const r = withLetters();
      r.type('B');
      r.type('B');
      r.type('B');
      const score = r.progress.score;
      const during: RoundEvent[] = [];
      for (let i = 0; i < calmSteps - 1; i += 1) {
        during.push(...r.type('A'), ...r.type('B'), ...r.type('C'));
        during.push(...r.step(CLOCK.stepSeconds, WIDTH));
      }
      expect(types(during).filter((t) => t !== 'spawned' && t !== 'targetChanged')).toEqual([]);
      expect(r.progress.score).toBe(score);
      expect(r.calming).toBe(true);
      expect(types(steps(r, 1))).toContain('calmOver');
      expect(r.calming).toBe(false);
      expect(types(r.type('A'))).toContain('hit');
    });

    it('keeps the letters falling during a calm down', () => {
      const r = withLetters();
      r.type('B');
      r.type('B');
      r.type('B');
      const before = r.letters.map((l) => l.y);
      steps(r, 30);
      r.letters.slice(0, 3).forEach((letter, i) => expect(letter.y).toBeGreaterThan(before[i] ?? 1));
    });

    it('starts counting from nothing after a calm down', () => {
      const r = withLetters();
      for (let i = 0; i < 4; i += 1) r.type('B');
      // The 4th was mashing; wrong keys from before don't count toward the next.
      steps(r, calmSteps);
      expect(r.calming).toBe(false);
      expect(types([...r.type('B'), ...r.type('B')])).toEqual(['wrongKey', 'wrongKey']);
      steps(r, 12);
      expect(types(r.type('B'))).toEqual(['wrongKey']);
      steps(r, 12);
      expect(types(r.type('B'))).toEqual(['calmDown']);
    });

    it('ends the calm down just before a game over that comes during one', () => {
      const r = round('challenge');
      // Mash all the time, so the calm down is on when the last life goes.
      let end: RoundEvent[] = [];
      let calmingBefore = false;
      for (let i = 0; i < 6000 && !r.over; i += 1) {
        if (!r.calming) {
          for (let k = 0; k < 3; k += 1) r.type('Z');
        }
        calmingBefore = r.calming;
        end = r.step(CLOCK.stepSeconds, WIDTH);
      }
      expect(r.over).toBe(true);
      expect(calmingBefore).toBe(true);
      expect(types(end).filter((t) => t === 'calmOver' || t === 'gameOver')).toEqual(['calmOver', 'gameOver']);
      expect(r.calming).toBe(false);
    });

    it('replays exactly: the same keys at the same steps bring the same calm downs', () => {
      const play = () => {
        const r = round('challenge', VOWELS, 9);
        const events: RoundEvent[] = [];
        for (let i = 0; i < 200; i += 1) {
          events.push(...r.step(CLOCK.stepSeconds, WIDTH));
          if (i % 7 === 0) events.push(...r.type('Z'));
          if (i % 50 === 0) events.push(...typeLowest(r), ...typeLowest(r), ...typeLowest(r));
        }
        return events;
      };
      const first = play();
      expect(types(first)).toContain('calmDown');
      expect(play()).toEqual(first);
    });
  });

  describe('nobody playing', () => {
    const idleSteps = Math.round(IDLE.seconds / CLOCK.stepSeconds);
    /** Steps until the round says nobody is playing, up to `limit` steps; how many steps it took, and the events. */
    function untilIdle(r: Round, limit = 4000, each: (step: number) => RoundEvent[] = () => []) {
      const events: RoundEvent[] = [];
      for (let i = 1; i <= limit; i += 1) {
        const step = r.step(CLOCK.stepSeconds, WIDTH);
        events.push(...step, ...each(i));
        if (step.some((e) => e.type === 'idle')) return { steps: i, events, last: step };
      }
      return { steps: null, events, last: [] };
    }
    const count = (events: readonly RoundEvent[], type: RoundEvent['type']) => events.filter((e) => e.type === type).length;

    it('Reto: 3 letters in a row reaching the bottom untouched, before the lives run out', () => {
      for (const seed of [1, 2, 3]) {
        const r = round('challenge', VOWELS, seed);
        const { steps, events, last } = untilIdle(r);
        expect(steps).not.toBeNull();
        expect(steps ?? Infinity).toBeLessThan(idleSteps);
        expect(count(events, 'miss')).toBe(IDLE.missesInARow);
        expect(types(last)).toContain('miss');
        // The step's last event, after the miss and everything it brought.
        expect(last.at(-1)).toEqual({ type: 'idle', lives: MODES.challenge.lives });
        expect(types(events)).not.toContain('gameOver');
        expect(events.filter((e) => e.type === 'miss').at(-1)).toMatchObject({ lives: (MODES.challenge.lives ?? 0) - 3 });
        // Nobody was playing: the misses give their lives back, and their clouds blow away.
        expect(last.slice(-2)).toEqual([
          { type: 'weather', clouds: 0, raining: false },
          { type: 'idle', lives: MODES.challenge.lives },
        ]);
        expect(r.progress.lives).toBe(MODES.challenge.lives);
        expect(r.weather).toEqual({ clouds: 0, raining: false });
      }
    });

    /** A Reto round with `lives` left, lost while someone was at the keys. */
    function retoWithLives(lives: number, seed = 1): Round {
      const r = round('challenge', VOWELS, seed);
      while ((r.progress.lives ?? 0) > lives) runPresent(r, CLOCK.stepSeconds * 10);
      expect(r.progress.lives).toBe(lives);
      // She's here up to the moment she walks away.
      r.type('Z');
      return r;
    }

    it('Reto: lives lost while she was playing stay lost; only the ones while she was away come back', () => {
      const r = retoWithLives(4);
      const { events, last } = untilIdle(r);
      expect(count(events, 'miss')).toBe(IDLE.missesInARow);
      expect(last.at(-1)).toEqual({ type: 'idle', lives: 4 });
      expect(r.progress.lives).toBe(4);
      expect(r.weather).toEqual({ clouds: 1, raining: false });
    });

    it('Reto: a second letter in a row that would end the game pauses it instead, and gives the lives back', () => {
      for (const lives of [2, 3]) {
        const r = retoWithLives(lives);
        const { events, last } = untilIdle(r);
        expect(count(events, 'miss')).toBe(Math.min(lives, IDLE.missesInARow));
        expect(types(events)).not.toContain('gameOver');
        expect(last.at(-1)).toEqual({ type: 'idle', lives });
        expect(r.over).toBe(false);
        expect(r.progress.lives).toBe(lives);
        expect(r.weather).toEqual({ clouds: 5 - lives, raining: false });
      }
    });

    it('Reto: with one life left, a single letter falling is a real game over', () => {
      const r = retoWithLives(1);
      const { steps, events } = untilIdle(r);
      expect(steps).toBeNull();
      expect(count(events, 'miss')).toBe(1);
      expect(types(events)).toContain('gameOver');
      expect(r.over).toBe(true);
    });

    it('Relajado: the pause carries no lives', () => {
      const { last } = untilIdle(round('relaxed', VOWELS, 1));
      expect(last.at(-1)).toEqual({ type: 'idle', lives: null });
    });

    it('Relajado: 20 seconds of game time with no key or tap, when fewer than 3 letters fell', () => {
      for (const seed of [1, 2, 3]) {
        const { steps, events } = untilIdle(round('relaxed', VOWELS, seed));
        expect(steps).toBe(idleSteps);
        expect(count(events, 'miss')).toBeLessThan(IDLE.missesInARow);
      }
    });

    it('a key, right or wrong, starts it over: the time and the misses', () => {
      // A wrong key every 5 seconds: two minutes of letters falling, and nobody-playing never comes.
      const r = round('relaxed', VOWELS, 1);
      const { steps, events } = untilIdle(r, Math.round(120 / CLOCK.stepSeconds), (i) => (i % 300 === 0 ? r.type('Z') : []));
      expect(steps).toBeNull();
      expect(count(events, 'miss')).toBeGreaterThan(IDLE.missesInARow);
      // A hit does too: catch a letter at 15 s, and it comes 20 s after that.
      const caught = round('relaxed', VOWELS, 1);
      const first = untilIdle(caught, 900);
      expect(first.steps).toBeNull();
      expect(types(typeLowest(caught))).toContain('hit');
      expect(untilIdle(caught).steps).toBe(idleSteps);
    });

    it('waits while the round isn’t stepped (a pause), and a resume starts it over', () => {
      const r = round('relaxed', VOWELS, 2);
      expect(untilIdle(r, idleSteps - 60).steps).toBeNull();
      // Paused: no steps, however long. Then the last second.
      expect(untilIdle(r, 60).steps).toBe(60);
      // A resume (`playerSeen`) gives the full 20 seconds again.
      const resumed = round('relaxed', VOWELS, 2);
      untilIdle(resumed, idleSteps - 60);
      resumed.playerSeen();
      expect(untilIdle(resumed).steps).toBe(idleSteps);
    });

    it('starts watching again after it comes', () => {
      const r = round('relaxed', VOWELS, 1);
      expect(untilIdle(r).steps).toBe(idleSteps);
      const again = untilIdle(r);
      expect(again.steps).not.toBeNull();
      expect(again.steps ?? Infinity).toBeLessThanOrEqual(idleSteps);
    });

    it('a calm down isn’t nobody playing: letters missed during one don’t count, and the wait starts at its end', () => {
      // Seed 6: A, E and I all reach the bottom between 9.5 and 9.9 seconds.
      const r = round('relaxed', VOWELS, 6);
      r.spawn('A', WIDTH, 0.1);
      r.spawn('E', WIDTH, 0.5);
      r.spawn('I', WIDTH, 0.9);
      expect(untilIdle(r, Math.round(9.4 / CLOCK.stepSeconds)).steps).toBeNull();
      expect(types([...r.type('B'), ...r.type('B'), ...r.type('B')])).toContain('calmDown');
      const calm = untilIdle(r, Math.round(MASHING.calmDownSeconds / CLOCK.stepSeconds));
      expect(calm.steps).toBeNull();
      expect(count(calm.events, 'miss')).toBe(3);
      expect(types(calm.events)).toContain('calmOver');
      // The calm down ended on its last step; 20 seconds from then.
      expect(untilIdle(r).steps).toBe(idleSteps);
    });

    it('replays exactly from the same seed', () => {
      const play = () => untilIdle(round('challenge', VOWELS, 4)).events;
      expect(play()).toEqual(play());
    });
  });

  describe('spawning a given letter (debug hook)', () => {
    it('puts the letter at the top, where asked, and it can be typed', () => {
      const r = round('challenge');
      const events = r.spawn('E', WIDTH, 0.5);
      expect(types(events)).toEqual(['spawned', 'targetChanged']);
      expect(r.letters).toEqual([expect.objectContaining({ letter: 'E', x: 0.5, y: 0 })]);
      expect(types(r.type('E'))).toEqual(['hit', 'targetChanged']);
    });

    it('moves a spot that would stick out back inside', () => {
      const r = round('challenge');
      r.spawn('A', WIDTH, 0);
      r.spawn('U', WIDTH, 1);
      expect(r.letters.map((l) => l.x)).toEqual([WIDTH / 2, 1 - WIDTH / 2]);
    });

    it('picks a free spot when no x is given', () => {
      const r = round('challenge');
      r.spawn('A', WIDTH);
      const [letter] = r.letters;
      expect(letter?.x).toBeGreaterThanOrEqual(WIDTH / 2);
      expect(letter?.x).toBeLessThanOrEqual(1 - WIDTH / 2);
    });

    it('refuses a letter outside the set, one already on screen, or a spot off the screen', () => {
      const r = round('challenge');
      expect(() => r.spawn('B', WIDTH)).toThrow(/not in this game/);
      r.spawn('A', WIDTH);
      expect(() => r.spawn('A', WIDTH)).toThrow(/already on screen/);
      expect(() => r.spawn('E', WIDTH, 1.5)).toThrow(/from 0 to 1/);
    });

    it('replays exactly with the same spawns at the same steps', () => {
      const play = () => {
        const r = round('challenge', VOWELS, 7);
        const events = run(r, 1);
        events.push(...r.spawn('O', WIDTH));
        events.push(...run(r, 5));
        return events;
      };
      expect(play()).toEqual(play());
    });
  });
});

describe('Round colors', () => {
  it('gives each letter a palette color that no other letter on screen has', () => {
    // At Reto's top level, where the most letters fall at once.
    const r = round('challenge', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'] as Letter[], 5, rewardsRandom(5), 8);
    let most = 0;
    for (let t = 0; t < 120; t += CLOCK.stepSeconds) {
      r.step(CLOCK.stepSeconds, WIDTH);
      const colors = r.letters.map((l) => l.color);
      expect(new Set(colors).size).toBe(colors.length);
      for (const color of colors) expect(LOOK.letterColors).toContain(color);
      most = Math.max(most, colors.length);
      // Catch each letter just before it lands, so the screen fills up.
      const lowest = [...r.letters].sort((a, b) => b.y - a.y)[0];
      if (lowest !== undefined && lowest.y > 0.9) r.type(lowest.letter);
    }
    expect(r.over).toBe(false);
    expect(most).toBeGreaterThanOrEqual(3);
  });

  it('picks the same colors for the same seed', () => {
    const colors = () => {
      const r = round('challenge', VOWELS, 9);
      return run(r, 20).flatMap((e) => (e.type === 'spawned' ? [e.letter.color] : []));
    };
    expect(colors().length).toBeGreaterThan(1);
    expect(colors()).toEqual(colors());
  });
});
