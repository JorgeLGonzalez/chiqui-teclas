/**
 * Whether the game is in tap mode (SPEC: Input, Tap mode): the keyboard hint
 * becomes the keyboard the child plays on, for an iPad with no keyboard.
 * Pure: no Phaser, React or DOM.
 */

/** The Setup option: Automatic (the default), On or Off. */
export type TapModeSetting = 'auto' | 'on' | 'off';

/** What the page knows about the device, for Automatic. */
export interface TapDevice {
  /** The device's main pointer is a finger: `(pointer: coarse)`. */
  readonly coarsePointer: boolean;
  /** A physical letter key has been pressed on this page. */
  readonly letterKeyPressed: boolean;
}

/**
 * On and Off are what they say. Automatic is on for a finger as the main
 * pointer, until a physical letter key is pressed, and then off for the rest
 * of the page, so an iPad with a keyboard plays as with no tap mode.
 */
export function isTapMode(setting: TapModeSetting, device: TapDevice): boolean {
  switch (setting) {
    case 'on':
      return true;
    case 'off':
      return false;
    case 'auto':
      return device.coarsePointer && !device.letterKeyPressed;
  }
}
