import { describe, expect, it } from 'vitest';
import { MASHING } from '../config';
import { calming, keyPressed, NOT_MASHING, timePassed, type Mashing } from './mashing';

/** Presses keys at these times, wrong or not, and says which one (by index) started a calm down, if any. */
function press(keys: readonly (readonly [number, boolean])[], from: Mashing = NOT_MASHING) {
  let mashing = from;
  const calmDowns: number[] = [];
  keys.forEach(([at, wrong], index) => {
    const result = keyPressed(mashing, at, wrong);
    mashing = result.mashing;
    if (result.calmDown) calmDowns.push(index);
  });
  return { mashing, calmDowns };
}

const wrongAt = (...times: number[]) => times.map((t) => [t, true] as const);
const rightAt = (...times: number[]) => times.map((t) => [t, false] as const);

describe('key mashing', () => {
  it('uses the spec’s numbers', () => {
    expect(MASHING).toMatchObject({
      wrongKeys: 4,
      wrongKeysSeconds: 1,
      fastKeys: 3,
      fastKeysSeconds: 0.1,
      calmDownSeconds: 2,
    });
  });

  it('calls 4 wrong keys within 1 second mashing, on the 4th', () => {
    const { mashing, calmDowns } = press(wrongAt(0, 0.3, 0.6, 0.95));
    expect(calmDowns).toEqual([3]);
    expect(calming(mashing)).toBe(true);
    expect(mashing.calmUntil).toBe(0.95 + MASHING.calmDownSeconds);
  });

  it('lets 4 wrong keys spread over a second or more go', () => {
    expect(press(wrongAt(0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4)).calmDowns).toEqual([]);
    expect(press(wrongAt(0, 0.25, 0.5, 1)).calmDowns).toEqual([]);
  });

  it('counts only wrong keys toward the 4, but every key toward the 3 fast ones', () => {
    // Three wrong keys and a right one in a second: not mashing.
    expect(press([...wrongAt(0, 0.3, 0.6), ...rightAt(0.9)]).calmDowns).toEqual([]);
    // Three keys within 0.1 seconds, right or wrong, are.
    expect(press(rightAt(5, 5.05, 5.09)).calmDowns).toEqual([2]);
    expect(press([...rightAt(5), ...wrongAt(5.02), ...rightAt(5.04)]).calmDowns).toEqual([2]);
  });

  it('calls 3 keys at the same moment mashing (a palm, or a hand flat on the screen)', () => {
    expect(press(rightAt(7, 7, 7)).calmDowns).toEqual([2]);
  });

  it('lets a quick pair, or 3 keys over more than 0.1 seconds, go', () => {
    expect(press(rightAt(0, 0.02, 0.2, 0.22, 0.4, 0.42)).calmDowns).toEqual([]);
    expect(press(rightAt(0, 0.06, 0.12)).calmDowns).toEqual([]);
  });

  it('lets 3 keys exactly 0.1 seconds apart on the 60 Hz clock go, though the sum drifts a hair under', () => {
    let now = 0;
    for (let i = 0; i < 6; i += 1) now += 1 / 60;
    expect(now).toBeLessThan(0.1);
    expect(press(rightAt(0, 0, now)).calmDowns).toEqual([]);
  });

  it('does nothing with keys during a calm down, and doesn’t make it longer', () => {
    const started = press(wrongAt(0, 0.1, 0.2, 0.3)).mashing;
    const during = press([...rightAt(0.5, 0.5, 0.5), ...wrongAt(1, 1.1, 1.2, 1.3)], started);
    expect(during.calmDowns).toEqual([]);
    expect(during.mashing).toEqual(started);
    expect(during.mashing.calmUntil).toBe(0.3 + MASHING.calmDownSeconds);
  });

  it('ends the calm down when its time is up, and not before', () => {
    const started = press(rightAt(1, 1, 1)).mashing;
    expect(timePassed(started, 2.9)).toEqual({ mashing: started, calmOver: false });
    expect(timePassed(started, 3)).toEqual({ mashing: NOT_MASHING, calmOver: true });
  });

  it('ends it on a clock summed from steps that adds up to a hair under', () => {
    const started = press(rightAt(0, 0, 0)).mashing;
    let now = 0;
    for (let i = 0; i < 120; i += 1) now += 1 / 60;
    expect(timePassed(started, now).calmOver).toBe(true);
  });

  it('starts counting again from nothing after a calm down', () => {
    const started = press(wrongAt(0, 0.1, 0.2, 0.3)).mashing;
    const over = timePassed(started, 2.3).mashing;
    // Wrong keys from before the calm down don't count: three more aren't mashing yet.
    expect(press(wrongAt(2.4, 2.5, 2.6), over).calmDowns).toEqual([]);
    // Nor do keys pressed during it toward the fast ones.
    const pressedDuring = press(rightAt(2.25, 2.25), started).mashing;
    expect(press(rightAt(2.3), timePassed(pressedDuring, 2.3).mashing).calmDowns).toEqual([]);
  });

  it('does nothing to time with no calm down', () => {
    const { mashing } = press(wrongAt(0, 0.1));
    expect(timePassed(mashing, 10)).toEqual({ mashing, calmOver: false });
  });
});
