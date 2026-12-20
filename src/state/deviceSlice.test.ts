import { describe, expect, it } from 'vitest';
import { DEFAULT_DEVICE, deviceSlice, letterKeyPressed, pointerChanged, selectTapMode } from './deviceSlice';
import { DEFAULT_SETTINGS } from './settingsSlice';

const reduce = deviceSlice.reducer;

describe('device slice', () => {
  it('starts with a fine pointer and no letter key pressed', () => {
    expect(reduce(undefined, { type: 'unknown' })).toEqual(DEFAULT_DEVICE);
    expect(DEFAULT_DEVICE).toEqual({ coarsePointer: false, letterKeyPressed: false });
  });

  it('follows the pointer', () => {
    const coarse = reduce(DEFAULT_DEVICE, pointerChanged({ coarse: true }));
    expect(coarse.coarsePointer).toBe(true);
    expect(reduce(coarse, pointerChanged({ coarse: false })).coarsePointer).toBe(false);
  });

  it('remembers a letter key press', () => {
    expect(reduce(DEFAULT_DEVICE, letterKeyPressed()).letterKeyPressed).toBe(true);
  });
});

describe('selectTapMode', () => {
  it('is on with Automatic on a touch screen until a letter key is pressed', () => {
    const touch = reduce(DEFAULT_DEVICE, pointerChanged({ coarse: true }));
    expect(selectTapMode({ settings: DEFAULT_SETTINGS, device: touch })).toBe(true);
    expect(selectTapMode({ settings: DEFAULT_SETTINGS, device: reduce(touch, letterKeyPressed()) })).toBe(false);
  });

  it('follows On and Off', () => {
    expect(selectTapMode({ settings: { ...DEFAULT_SETTINGS, tapMode: 'on' }, device: DEFAULT_DEVICE })).toBe(true);
    const touch = { coarsePointer: true, letterKeyPressed: false };
    expect(selectTapMode({ settings: { ...DEFAULT_SETTINGS, tapMode: 'off' }, device: touch })).toBe(false);
  });
});
