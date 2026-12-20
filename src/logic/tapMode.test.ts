import { describe, expect, it } from 'vitest';
import { isTapMode, type TapDevice } from './tapMode';

const devices: readonly TapDevice[] = [
  { coarsePointer: false, letterKeyPressed: false },
  { coarsePointer: false, letterKeyPressed: true },
  { coarsePointer: true, letterKeyPressed: false },
  { coarsePointer: true, letterKeyPressed: true },
];

describe('isTapMode', () => {
  it('is always on with On, whatever the device', () => {
    for (const device of devices) expect(isTapMode('on', device)).toBe(true);
  });

  it('is always off with Off, whatever the device', () => {
    for (const device of devices) expect(isTapMode('off', device)).toBe(false);
  });

  it('is on with Automatic for a finger as the main pointer', () => {
    expect(isTapMode('auto', { coarsePointer: true, letterKeyPressed: false })).toBe(true);
  });

  it('is off with Automatic for a mouse or trackpad', () => {
    expect(isTapMode('auto', { coarsePointer: false, letterKeyPressed: false })).toBe(false);
  });

  it('turns off with Automatic once a physical letter key is pressed', () => {
    expect(isTapMode('auto', { coarsePointer: true, letterKeyPressed: true })).toBe(false);
    expect(isTapMode('auto', { coarsePointer: false, letterKeyPressed: true })).toBe(false);
  });
});
