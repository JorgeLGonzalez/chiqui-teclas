import { describe, expect, it } from 'vitest';
import { REWARDS } from '../config';
import {
  balloon,
  bounceBetween,
  fadeOut,
  fireworksLetter,
  fireworksSpark,
  butterflyLetter,
  snackLetter,
  snackTongue,
  jelly,
  spinBounce,
  type Box,
  type Pose,
} from './fancyMotion';

const BOX: Box = { left: 50, top: 50, right: 950, bottom: 650 };
const FONT = 100;

/** `count + 1` evenly spaced moments from 0 to 1. */
function moments(count = 60): number[] {
  return Array.from({ length: count + 1 }, (_, i) => i / count);
}

function inBox(pose: Pose, box: Box = BOX) {
  expect(pose.x).toBeGreaterThanOrEqual(box.left - 1e-9);
  expect(pose.x).toBeLessThanOrEqual(box.right + 1e-9);
  expect(pose.y).toBeGreaterThanOrEqual(box.top - 1e-9);
  expect(pose.y).toBeLessThanOrEqual(box.bottom + 1e-9);
}

describe('fancy motion', () => {
  it('fades out from `fadeFrom` to nothing at the end', () => {
    expect(fadeOut(0)).toBe(1);
    expect(fadeOut(REWARDS.fancy.fadeFrom)).toBe(1);
    expect(fadeOut(1)).toBe(0);
    expect(fadeOut(0.5, 0)).toBe(0.5);
    expect(fadeOut(2)).toBe(0);
  });

  it('bounces a position back and forth between two walls', () => {
    expect(bounceBetween(5, 0, 10)).toBe(5);
    expect(bounceBetween(12, 0, 10)).toBe(8);
    expect(bounceBetween(25, 0, 10)).toBe(5);
    expect(bounceBetween(-3, 0, 10)).toBe(3);
    expect(bounceBetween(7, 4, 4)).toBe(4);
  });

  describe('spin and bounce', () => {
    it('starts where the letter was caught and stays in the play area, fading at the end', () => {
      const from = { x: 200, y: 500 };
      expect(spinBounce(0, from, BOX)).toMatchObject({ x: 200, y: 500, angle: 0, alpha: 1 });
      for (const t of moments()) inBox(spinBounce(t, from, BOX));
      expect(spinBounce(1, from, BOX).alpha).toBe(0);
    });

    it('bounces off the edges a few times and spins toward the wider side', () => {
      const from = { x: 200, y: 500 };
      let turns = 0;
      let last = spinBounce(0, from, BOX);
      let direction = 1;
      for (const t of moments(300)) {
        const pose = spinBounce(t, from, BOX);
        const now = Math.sign(pose.x - last.x);
        if (now !== 0 && now !== direction) {
          turns += 1;
          direction = now;
        }
        last = pose;
      }
      expect(turns).toBeGreaterThanOrEqual(1);
      expect(spinBounce(1, from, BOX).angle).toBe(360 * REWARDS.fancy.spinBounce.turns);
      expect(spinBounce(1, { x: 800, y: 500 }, BOX).angle).toBe(-360 * REWARDS.fancy.spinBounce.turns);
    });
  });

  describe('balloon', () => {
    it('floats up to the top, swaying within the play area, and fades near the top', () => {
      const from = { x: 60, y: 600 };
      expect(balloon(0, from, BOX, FONT)).toMatchObject({ x: 60, y: 600, alpha: 1 });
      let lastY = Number.POSITIVE_INFINITY;
      for (const t of moments()) {
        const pose = balloon(t, from, BOX, FONT);
        inBox(pose);
        expect(pose.y).toBeLessThanOrEqual(lastY);
        lastY = pose.y;
        expect(Math.abs(pose.angle)).toBeLessThanOrEqual(REWARDS.fancy.balloon.tiltDegrees);
      }
      const end = balloon(1, from, BOX, FONT);
      expect(end.y).toBeCloseTo(BOX.top);
      expect(end.alpha).toBe(0);
      expect(end.scaleX).toBeCloseTo(REWARDS.fancy.balloon.growTo);
    });

    it('sways side to side', () => {
      const xs = moments().map((t) => balloon(t, { x: 500, y: 600 }, BOX, FONT).x);
      expect(Math.max(...xs)).toBeGreaterThan(500 + FONT * 0.4);
      expect(Math.min(...xs)).toBeLessThan(500 - FONT * 0.4);
    });
  });

  describe('fireworks', () => {
    it('the letter swells in place and is gone early', () => {
      const from = { x: 300, y: 300 };
      const { letterScale, letterUntil } = REWARDS.fancy.fireworks;
      expect(fireworksLetter(0, from)).toMatchObject({ x: 300, y: 300, scaleX: 1, alpha: 1 });
      expect(fireworksLetter(letterUntil, from)).toMatchObject({ x: 300, y: 300, scaleX: letterScale, alpha: 0 });
      expect(fireworksLetter(1, from).alpha).toBe(0);
    });

    it('the sparks fly out evenly round the circle, the first straight up, then drop and fade', () => {
      const from = { x: 300, y: 300 };
      const first = fireworksSpark(0.3, from, 0, 4, 200, 0);
      expect(first.x).toBeCloseTo(300);
      expect(first.y).toBeLessThan(300);
      const right = fireworksSpark(0.3, from, 1, 4, 200, 0);
      expect(right.x).toBeGreaterThan(300);
      expect(right.y).toBeCloseTo(300);
      expect(fireworksSpark(0, from, 2, 4, 200, 80)).toMatchObject({ x: 300, y: 300, alpha: 1 });
      const end = fireworksSpark(1, from, 1, 4, 200, 80);
      expect(end.x).toBeCloseTo(500);
      expect(end.y).toBeCloseTo(380);
      expect(end.alpha).toBe(0);
    });
  });

  it('butterfly: the letter shrinks away in place, and is gone before the end', () => {
    const from = { x: 400, y: 200 };
    expect(butterflyLetter(0, from)).toMatchObject({ ...from, scaleX: 1, alpha: 1 });
    expect(butterflyLetter(REWARDS.fancy.butterfly.letterUntil, from)).toMatchObject({ ...from, scaleX: 0, alpha: 0 });
  });

  it('snack: the tongue reaches the letter, holds it, and pulls it into the mouth', () => {
    const { catchAt, pullFrom, eatenAt, shrinkTo } = REWARDS.fancy.snack;
    const from = { x: 700, y: 100 };
    const mouth = { x: 300, y: 550 };
    expect([0, catchAt, pullFrom, eatenAt, 1].map(snackTongue)).toEqual([0, 1, 1, 0, 0]);
    // The letter waits for the tongue, then moves with its tip.
    expect(snackLetter(0, from, mouth)).toMatchObject({ ...from, scaleX: 1, alpha: 1 });
    expect(snackLetter(pullFrom, from, mouth)).toMatchObject({ ...from, scaleX: 1, alpha: 1 });
    const halfway = (pullFrom + eatenAt) / 2;
    expect(snackLetter(halfway, from, mouth).x).toBeCloseTo(mouth.x + (from.x - mouth.x) * snackTongue(halfway));
    expect(snackLetter(eatenAt, from, mouth)).toMatchObject({ ...mouth, scaleX: shrinkTo, alpha: 0 });
  });

  describe('jelly', () => {
    it('stays in place, swells, wobbles and shrinks away to nothing', () => {
      const from = { x: 400, y: 200 };
      const { swellTo, swellUntil } = REWARDS.fancy.jelly;
      expect(jelly(0, from)).toMatchObject({ x: 400, y: 200, scaleX: 1, scaleY: 1 });
      const swollen = jelly(swellUntil, from);
      expect((swollen.scaleX + swollen.scaleY) / 2).toBeCloseTo(swellTo);
      const squashes = moments(200).map((t) => jelly(t, from).scaleX - jelly(t, from).scaleY);
      expect(Math.max(...squashes)).toBeGreaterThan(0.1);
      expect(Math.min(...squashes)).toBeLessThan(-0.1);
      const end = jelly(1, from);
      expect(end.scaleX).toBeCloseTo(0);
      expect(end.scaleY).toBeCloseTo(0);
      for (const t of moments()) expect(jelly(t, from)).toMatchObject({ x: 400, y: 200 });
    });
  });
});
