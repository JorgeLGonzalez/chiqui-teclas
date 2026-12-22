/**
 * How a fancy hit's letter moves (SPEC: Rewards, Fancy hits). Each effect is
 * a pure function of how far through it is, `t` from 0 to 1, so the scene
 * only applies the pose it gets on each frame. Pure: no Phaser, React or
 * DOM, and no randomness: an effect always plays the same way from the same
 * spot. Any one unit for lengths; angles in degrees.
 */
import { REWARDS } from '../config';
import type { Point } from './starBurst';

/** Where and how a letter (or a spark) is drawn at a moment of its effect. */
export interface Pose {
  readonly x: number;
  readonly y: number;
  /** Degrees, clockwise. */
  readonly angle: number;
  readonly scaleX: number;
  readonly scaleY: number;
  /** Out of 1, before the effect's own see-through `REWARDS.fancy.alpha`. */
  readonly alpha: number;
}

/** Where a letter's center may go: the play area, less half a letter on each side. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const { fancy } = REWARDS;

/** `t` kept in [0, 1]. */
function clamp01(t: number): number {
  return Math.min(Math.max(t, 0), 1);
}

/** Fast at first, slowing to a stop: 0 at 0, 1 at 1. */
function easeOut(t: number): number {
  return 1 - (1 - t) ** 2;
}

/** Slow, faster, slow: 0 at 0, 1 at 1. */
function smoothStep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 1 until `from`, then down to 0 at 1. */
export function fadeOut(t: number, from: number = fancy.fadeFrom): number {
  const at = clamp01(t);
  return at <= from ? 1 : 1 - (at - from) / (1 - from);
}

/**
 * A position moved freely to `value`, bounced back and forth between `min`
 * and `max` as off two walls: what's past one wall comes back from it.
 */
export function bounceBetween(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  const period = 2 * span;
  const along = (((value - min) % period) + period) % period;
  return min + (along <= span ? along : period - along);
}

/**
 * Spin and bounce: from `from`, it flies off up and toward the wider side of
 * the box, bouncing off its edges, spinning that way, slowing down, and fades.
 */
export function spinBounce(t: number, from: Point, box: Box): Pose {
  const { acrossWidths, upHeights, turns } = fancy.spinBounce;
  const at = clamp01(t);
  const moved = easeOut(at);
  const toward = from.x <= (box.left + box.right) / 2 ? 1 : -1;
  return {
    x: bounceBetween(from.x + toward * acrossWidths * (box.right - box.left) * moved, box.left, box.right),
    y: bounceBetween(from.y - upHeights * (box.bottom - box.top) * moved, box.top, box.bottom),
    angle: toward * 360 * turns * moved,
    scaleX: 1,
    scaleY: 1,
    alpha: fadeOut(at),
  };
}

/**
 * Balloon: it floats up from `from` to the top of the box, swaying side to
 * side (within the box) and tilting with the sway, grows a little, and fades
 * near the top.
 */
export function balloon(t: number, from: Point, box: Box, fontSize: number): Pose {
  const { swayOfFontSize, swings, tiltDegrees, growTo } = fancy.balloon;
  const at = clamp01(t);
  const wave = 2 * Math.PI * swings * at;
  const top = Math.min(box.top, from.y);
  const scale = 1 + (growTo - 1) * at;
  return {
    x: Math.min(Math.max(from.x + swayOfFontSize * fontSize * Math.sin(wave), box.left), box.right),
    y: from.y + (top - from.y) * smoothStep(at),
    angle: tiltDegrees * Math.cos(wave),
    scaleX: scale,
    scaleY: scale,
    alpha: fadeOut(at),
  };
}

/** Fireworks, the letter: it swells and is gone by `letterUntil` of the way through, in place. */
export function fireworksLetter(t: number, from: Point): Pose {
  const { letterScale, letterUntil } = fancy.fireworks;
  const at = clamp01(t / letterUntil);
  const scale = 1 + (letterScale - 1) * easeOut(at);
  return { x: from.x, y: from.y, angle: 0, scaleX: scale, scaleY: scale, alpha: 1 - at };
}

/**
 * Fireworks, spark `index` of `count`: from `from`, the sparks fly out evenly
 * round the circle (the first straight up) by `reach`, slowing down, drop by
 * `drop` as they fall, shrink a little, and fade.
 */
export function fireworksSpark(t: number, from: Point, index: number, count: number, reach: number, drop: number): Pose {
  const at = clamp01(t);
  const direction = (index / count) * 2 * Math.PI - Math.PI / 2;
  const out = reach * easeOut(at);
  const scale = 1 - 0.4 * at;
  return {
    x: from.x + Math.cos(direction) * out,
    y: from.y + Math.sin(direction) * out + drop * at * at,
    angle: 0,
    scaleX: scale,
    scaleY: scale,
    alpha: fadeOut(at),
  };
}

/**
 * Jelly: in place, it swells, wobbles (squashing one way while it stretches
 * the other, less and less), then shrinks away to nothing.
 */
export function jelly(t: number, from: Point): Pose {
  const { swellTo, swellUntil, wobble, wobbles, shrinkFrom } = fancy.jelly;
  const at = clamp01(t);
  let size: number;
  if (at < swellUntil) {
    size = 1 + (swellTo - 1) * easeOut(at / swellUntil);
  } else if (at < shrinkFrom) {
    size = swellTo;
  } else {
    size = swellTo * (1 - smoothStep((at - shrinkFrom) / (1 - shrinkFrom)));
  }
  const squash = wobble * (1 - at) * Math.sin(2 * Math.PI * wobbles * at);
  return { x: from.x, y: from.y, angle: 0, scaleX: size * (1 + squash), scaleY: size * (1 - squash), alpha: 1 };
}

/** Butterfly, the letter: it turns and shrinks away in place, by `letterUntil` of the way through, as the butterfly leaves it. */
export function butterflyLetter(t: number, from: Point): Pose {
  const { turnDegrees, letterUntil } = fancy.butterfly;
  const at = clamp01(t / letterUntil);
  const scale = 1 - smoothStep(at);
  return { x: from.x, y: from.y, angle: turnDegrees * at, scaleX: scale, scaleY: scale, alpha: 1 - at };
}

/**
 * Snack, the coquí's tongue: how far it's out, from its mouth (0) to the
 * letter (1). It shoots out, sticks for a moment, and pulls back in.
 */
export function snackTongue(t: number): number {
  const { catchAt, pullFrom, eatenAt } = fancy.snack;
  const at = clamp01(t);
  if (at <= pullFrom) return easeOut(clamp01(at / catchAt));
  return 1 - smoothStep(clamp01((at - pullFrom) / (eatenAt - pullFrom)));
}

/** Snack, the letter: in place until the tongue pulls it in to `mouth`, shrinking; then it's eaten. */
export function snackLetter(t: number, from: Point, mouth: Point): Pose {
  const { pullFrom, eatenAt, shrinkTo } = fancy.snack;
  const out = t <= pullFrom ? 1 : snackTongue(t);
  const scale = shrinkTo + (1 - shrinkTo) * out;
  return {
    x: mouth.x + (from.x - mouth.x) * out,
    y: mouth.y + (from.y - mouth.y) * out,
    angle: 0,
    scaleX: scale,
    scaleY: scale,
    alpha: t >= eatenAt ? 0 : 1,
  };
}
