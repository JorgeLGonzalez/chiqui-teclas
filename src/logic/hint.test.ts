import { describe, expect, it } from 'vitest';
import { HINT } from '../config';
import { helpAfterHit, helpAfterMiss, isLit, keysShown, lightLine, NO_HELP, type HintHelp } from './hint';

function misses(help: HintHelp, count: number): HintHelp {
  let current = help;
  for (let i = 0; i < count; i++) current = helpAfterMiss(current);
  return current;
}

function hits(help: HintHelp, count: number): HintHelp {
  let current = help;
  for (let i = 0; i < count; i++) current = helpAfterHit(current);
  return current;
}

describe('the hint’s safety net', () => {
  it('helps after the configured misses in a row, and not before', () => {
    expect(misses(NO_HELP, HINT.helpAfterMisses - 1).helping).toBe(false);
    expect(misses(NO_HELP, HINT.helpAfterMisses).helping).toBe(true);
  });

  it('needs the misses in a row: a hit between them starts the count over', () => {
    const almost = misses(NO_HELP, HINT.helpAfterMisses - 1);
    expect(misses(helpAfterHit(almost), HINT.helpAfterMisses - 1).helping).toBe(false);
  });

  it('keeps helping until the configured hits in a row', () => {
    const helping = misses(NO_HELP, HINT.helpAfterMisses);
    expect(hits(helping, HINT.helpUntilHits - 1).helping).toBe(true);
    expect(hits(helping, HINT.helpUntilHits)).toEqual(NO_HELP);
  });

  it('starts the hits over on a miss while helping', () => {
    const helping = misses(NO_HELP, HINT.helpAfterMisses);
    const interrupted = helpAfterMiss(hits(helping, HINT.helpUntilHits - 1));
    expect(hits(interrupted, HINT.helpUntilHits - 1).helping).toBe(true);
  });
});

describe('lightLine and isLit', () => {
  const late = { hintLight: 0.75 };
  const never = { hintLight: null };

  it('lights at the level’s line when the help fades', () => {
    expect(lightLine(late, NO_HELP, true)).toBe(0.75);
    expect(isLit(0.7, 0.75)).toBe(false);
    expect(isLit(0.75, 0.75)).toBe(true);
    expect(lightLine(never, NO_HELP, true)).toBeNull();
    expect(isLit(0.99, null)).toBe(false);
  });

  it('lights at once with "Always lit" or while the safety net helps', () => {
    expect(lightLine(never, NO_HELP, false)).toBe(0);
    expect(lightLine(never, misses(NO_HELP, HINT.helpAfterMisses), true)).toBe(0);
    expect(isLit(0, 0)).toBe(true);
  });
});

describe('keysShown', () => {
  it('follows the level on a physical keyboard', () => {
    expect(keysShown({ hintKeys: 'row' }, false, true, false)).toBe('row');
    expect(keysShown({ hintKeys: 'none' }, false, true, false)).toBe('none');
  });

  it('shows every key in tap mode, with "Always lit", and while helping', () => {
    expect(keysShown({ hintKeys: 'none' }, true, true, false)).toBe('all');
    expect(keysShown({ hintKeys: 'none' }, false, false, false)).toBe('all');
    expect(keysShown({ hintKeys: 'none' }, false, true, true)).toBe('all');
  });
});
