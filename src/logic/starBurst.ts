/**
 * Where a cheer's stars burst from (SPEC: Rewards, Cheer every 10 hits). They
 * burst out from where the letter was caught, but the whole ring of stars
 * stays on screen and clear of the sun and tap mode's pause button in the
 * top-right corner, so the center moves in just enough for that. Pure: no
 * Phaser, React or DOM; any one unit.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A circle the stars keep out of. */
export interface KeepOut extends Point {
  readonly radius: number;
}

/** Grid steps across the area's shorter side when searching for a free spot. */
const GRID_STEPS = 40;

/**
 * The burst's center: `at`, moved about the least that keeps a ring of
 * `reach` around it inside the `width` by `height` area and out of every
 * `keepOut`. When the area is too small for the ring, the center is the
 * area's middle on that axis; when no spot is free, it stays on screen only.
 */
export function burstCenter(at: Point, reach: number, width: number, height: number, keepOut: readonly KeepOut[]): Point {
  const clamp = (value: number, size: number) =>
    size <= 2 * reach ? size / 2 : Math.min(Math.max(value, reach), size - reach);
  const onScreen = (p: Point): Point => ({ x: clamp(p.x, width), y: clamp(p.y, height) });
  const free = (p: Point) => keepOut.every((c) => Math.hypot(p.x - c.x, p.y - c.y) >= c.radius + reach - 1e-9);
  const start = onScreen(at);
  if (free(start)) return start;

  // The candidates: straight out of each circle (the least move when one
  // circle is in the way), then a grid over the area for crowded corners.
  const candidates: Point[] = keepOut.map((c) => {
    const dx = start.x - c.x;
    const dy = start.y - c.y;
    const distance = Math.hypot(dx, dy);
    // Straight away from the circle's center; straight down from a dead center.
    const ux = distance === 0 ? 0 : dx / distance;
    const uy = distance === 0 ? 1 : dy / distance;
    return onScreen({ x: c.x + ux * (c.radius + reach), y: c.y + uy * (c.radius + reach) });
  });
  const step = Math.max(Math.min(width, height) / GRID_STEPS, 1);
  for (let x = 0; x <= width; x += step) {
    for (let y = 0; y <= height; y += step) candidates.push(onScreen({ x, y }));
  }
  let best: Point = start;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const p of candidates) {
    const distance = Math.hypot(p.x - start.x, p.y - start.y);
    if (distance < bestDistance && free(p)) {
      best = p;
      bestDistance = distance;
    }
  }
  return best;
}
