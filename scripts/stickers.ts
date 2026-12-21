/**
 * Draws the sticker book's stickers (SPEC: Rewards, Sticker book) as SVG, with
 * the garden's kit (`garden.ts`): flat bright colors, each layer edged with
 * the letters' dark outline, and a white die-cut edge all around, like a real
 * sticker. Every sticker is our own work, under the project's license
 * (CREDITS.md). No randomness: the same code always makes the same files,
 * which `stickers.test.ts` checks against the ones in `public/stickers/`.
 *
 * `make-stickers.ts` writes them; run `npm run stickers` after changing this file.
 */
import {
  add,
  circle,
  coquiPicture,
  ellipse,
  hibiscus,
  leaf,
  line,
  n,
  OUTLINE,
  picture,
  polygon,
  strap,
  turn,
  type Layer,
  type Plant,
  type Point,
  type Shape,
} from './garden.ts';

/** The white edge around each sticker, in its own units. */
const BACKING = 9;
/** Above every sticker's shapes, so its picture ends at the bottom of its drawing. */
const BASE: Point = [0, -1000];

const C = {
  yellow: '#ffd23f',
  orange: '#ff9f1c',
  red: '#ef3b36',
  pink: '#ff4f6d',
  magenta: '#d81b8c',
  purple: '#8e5bd6',
  blue: '#3a86ff',
  sky: '#5ec8f2',
  green: '#4caf50',
  darkGreen: '#2f7d3a',
  lime: '#8bc34a',
  white: '#ffffff',
  cheek: '#ff8fa3',
  brown: '#7a4a00',
};

function sticker(layers: readonly Layer[]): Plant {
  return picture(BASE, layers, { backing: BACKING });
}

/** Any path, with the points that bound it. */
function pathShape(d: string, points: readonly Point[]): Shape {
  return { svg: `<path d="${d}"/>`, points };
}

/** A dot: a round line end with no length. */
function dot([x, y]: Point, size: number, color: string = OUTLINE) {
  return { shape: line([[x, y], [x, y + 0.1]]), stroke: color, width: size };
}

/** A smile from `left` to `right`, dipping `depth`. */
function smile(left: Point, right: Point, depth: number, width = 3) {
  const middle: Point = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2 + depth * 2];
  return { shape: line([left, middle, right]), stroke: OUTLINE, width };
}

/** A happy face: two eyes, a smile and pink cheeks, around `center`, `size` across. */
function face(center: Point, size: number) {
  const k = size / 40;
  const at = ([x, y]: Point): Point => [center[0] + x * k, center[1] + y * k];
  return [
    dot(at([-11, -5]), 7 * k),
    dot(at([11, -5]), 7 * k),
    smile(at([-9, 6]), at([9, 6]), 5 * k, 3 * k),
    dot(at([-19, 5]), 9 * k, C.cheek),
    dot(at([19, 5]), 9 * k, C.cheek),
  ];
}

/** A star's points: `count` tips at `outer`, between them `inner`, the first straight up. */
function starPoints(center: Point, outer: number, inner: number, count = 5): Point[] {
  return Array.from({ length: count * 2 }, (_, i) =>
    add(center, turn([0, -(i % 2 === 0 ? outer : inner)], (180 / count) * i)),
  );
}

/** The sun, smiling, with its rays. */
function sol(): Plant {
  const center: Point = [0, -64];
  const rays = Array.from({ length: 12 }, (_, i) =>
    polygon([add(center, turn([-10, -46], i * 30)), add(center, turn([0, -64], i * 30)), add(center, turn([10, -46], i * 30))]),
  );
  return sticker([
    { fills: rays.map((shape) => ({ shape, fill: C.orange })) },
    { fills: [{ shape: circle(center, 46), fill: C.yellow }], lines: face(center, 44) },
  ]);
}

/** A star with a happy face. */
function estrella(): Plant {
  const center: Point = [0, -62];
  return sticker([{ fills: [{ shape: polygon(starPoints(center, 64, 28)), fill: C.yellow }], lines: face([0, -56], 30) }]);
}

/** A heart, with a shine. */
function corazon(): Plant {
  const heart = pathShape(
    'M0 -86 C-24 -116 -72 -104 -64 -62 C-58 -34 -22 -18 0 -4 C22 -18 58 -34 64 -62 C72 -104 24 -116 0 -86 Z',
    [
      [-68, -108],
      [68, -4],
    ],
  );
  return sticker([
    {
      fills: [{ shape: heart, fill: C.pink }],
      lines: [{ shape: line([[-44, -92], [-52, -80], [-48, -64]]), stroke: C.white, width: 7 }],
    },
  ]);
}

/** A rainbow, its ends in two clouds. */
function arcoiris(): Plant {
  const y = -14;
  const colors = [C.red, C.orange, C.yellow, C.green, C.blue];
  const bands = colors.map((fill, i) => {
    const outer = 70 - i * 10;
    const inner = outer - 10;
    return {
      shape: pathShape(
        `M${-outer} ${y} A${outer} ${outer} 0 0 1 ${outer} ${y} L${inner} ${y} A${inner} ${inner} 0 0 0 ${-inner} ${y} Z`,
        [
          [-outer, y - outer],
          [outer, y],
        ],
      ),
      fill,
    };
  });
  const cloud = (x: number) => [
    { shape: circle([x - 14, y + 2], 12), fill: C.white },
    { shape: circle([x + 14, y + 2], 12), fill: C.white },
    { shape: circle([x, y - 6], 15), fill: C.white },
  ];
  return sticker([{ fills: bands }, { fills: cloud(-54) }, { fills: cloud(54) }]);
}

/** A butterfly, wings open. */
function mariposa(): Plant {
  const body: Point = [0, -62];
  return sticker([
    {
      fills: [
        { shape: leaf(body, -52, 62, 58), fill: C.purple },
        { shape: leaf(body, 52, 62, 58), fill: C.purple },
        { shape: leaf(body, -128, 46, 44), fill: C.magenta },
        { shape: leaf(body, 128, 46, 44), fill: C.magenta },
      ],
    },
    {
      fills: [
        { shape: circle([-34, -84], 9), fill: C.yellow },
        { shape: circle([34, -84], 9), fill: C.yellow },
        { shape: circle([-26, -40], 6), fill: C.orange },
        { shape: circle([26, -40], 6), fill: C.orange },
      ],
    },
    {
      fills: [{ shape: ellipse(body, 7, 30), fill: '#5a3d2b' }],
      lines: [
        { shape: line([[-3, -90], [-6, -102], [-16, -108]]), stroke: OUTLINE, width: 3 },
        { shape: line([[3, -90], [6, -102], [16, -108]]), stroke: OUTLINE, width: 3 },
        dot([-16, -108], 7),
        dot([16, -108], 7),
      ],
    },
  ]);
}

/** The coquí from the garden, sitting and smiling. */
function coqui(): Plant {
  return coquiPicture('open', { backing: BACKING });
}

/** A red hibiscus, the amapola of Puerto Rico's gardens, with two leaves. */
function amapola(): Plant {
  const center: Point = [0, -62];
  return sticker([
    {
      fills: [
        { shape: leaf(center, -125, 72, 36), fill: C.green },
        { shape: leaf(center, 135, 66, 34), fill: C.darkGreen },
      ],
    },
    hibiscus(center, 56, C.red, '#8b1028', 10),
  ]);
}

/** A fish swimming left, blowing bubbles. */
function pez(): Plant {
  const tail = polygon([
    [40, -46],
    [78, -74],
    [70, -46],
    [78, -18],
  ]);
  const fin = polygon([
    [-12, -74],
    [10, -92],
    [22, -72],
  ]);
  return sticker([
    { fills: [{ shape: tail, fill: '#ff6b1c' }, { shape: fin, fill: '#ff6b1c' }] },
    {
      fills: [{ shape: ellipse([0, -46], 50, 32), fill: C.orange }],
      lines: [
        { shape: line([[2, -74], [10, -46], [2, -18]]), stroke: C.white, width: 6 },
        { shape: line([[22, -70], [28, -46], [22, -22]]), stroke: C.white, width: 6 },
        { shape: line([[-46, -38], [-40, -34], [-34, -36]]), stroke: OUTLINE, width: 3 },
      ],
    },
    { fills: [{ shape: circle([-26, -54], 9), fill: C.white }], lines: [dot([-28, -54], 7)] },
    { fills: [{ shape: circle([-66, -74], 6), fill: C.sky }, { shape: circle([-74, -92], 4.5), fill: C.sky }] },
  ]);
}

/** A sea turtle, the tinglar, walking right. */
function tortuga(): Plant {
  const shell = pathShape('M-54 -32 A54 48 0 0 1 54 -32 Z', [
    [-54, -80],
    [54, -32],
  ]);
  return sticker([
    {
      fills: [
        { shape: ellipse([-34, -22], 13, 11), fill: C.lime },
        { shape: ellipse([34, -22], 13, 11), fill: C.lime },
        { shape: circle([68, -44], 17), fill: C.lime },
        { shape: leaf([-52, -34], -110, 18, 10), fill: C.lime },
      ],
      lines: [dot([74, -48], 6), smile([68, -38], [80, -40], 2, 2.5)],
    },
    {
      fills: [
        { shape: shell, fill: C.darkGreen },
        { shape: ellipse([0, -32], 58, 7), fill: '#3f9a45' },
      ],
    },
    {
      fills: [{ shape: polygon(Array.from({ length: 6 }, (_, i) => add([0, -58], turn([0, -15], i * 60 + 30)))), fill: C.lime }],
      lines: [
        { shape: line([[-13, -50], [-34, -38]]), stroke: C.lime, width: 4 },
        { shape: line([[13, -50], [34, -38]]), stroke: C.lime, width: 4 },
        { shape: line([[0, -73], [0, -78]]), stroke: C.lime, width: 4 },
      ],
    },
  ]);
}

/** A ripe mango with its leaf. */
function mango(): Plant {
  const fruit = pathShape('M0 -104 C44 -106 56 -42 22 -12 C2 6 -46 -2 -46 -50 C-46 -84 -26 -104 0 -104 Z', [
    [-46, -106],
    [56, 6],
  ]);
  return sticker([
    { fills: [{ shape: leaf([2, -102], 62, 50, 22), fill: C.green }, { shape: strap([0, -100], 8, 14, 6), fill: '#6d4426' }] },
    {
      fills: [
        { shape: fruit, fill: '#ffb703' },
        { shape: circle([12, -40], 22), fill: '#ff7b3a' },
      ],
      lines: [{ shape: line([[-30, -76], [-32, -62], [-28, -50]]), stroke: '#fff3b0', width: 6 }],
    },
  ]);
}

/** A pineapple with its crown. */
function pina(): Plant {
  const center: Point = [0, -50];
  const crosses = [];
  for (let row = -2; row <= 2; row += 1) {
    for (let col = -2; col <= 2; col += 1) {
      const x = col * 14 + (row % 2 === 0 ? 0 : 7);
      const y = center[1] + row * 17;
      if ((x / 28) ** 2 + ((y - center[1]) / 40) ** 2 > 1) continue;
      crosses.push(
        { shape: line([[x - 4, y - 4], [x + 4, y + 4]]), stroke: '#d9861a', width: 3 },
        { shape: line([[x - 4, y + 4], [x + 4, y - 4]]), stroke: '#d9861a', width: 3 },
      );
    }
  }
  const crown = [-42, -21, 0, 21, 42].map((degrees, i) => ({
    shape: strap([0, -92], degrees, [42, 52, 60, 52, 42][i] ?? 50, 15, degrees * 0.2),
    fill: i % 2 === 0 ? C.green : C.darkGreen,
  }));
  return sticker([{ fills: crown }, { fills: [{ shape: ellipse(center, 36, 46), fill: '#ffc93c' }], lines: crosses }]);
}

/** A crescent moon, asleep, with two stars. */
function luna(): Plant {
  const moon = pathShape('M20 -106 A50 50 0 1 0 20 -14 A50 50 0 0 1 20 -106 Z', [
    [-30, -110],
    [20, -10],
  ]);
  return sticker([
    {
      fills: [{ shape: moon, fill: '#ffe680' }],
      lines: [
        { shape: line([[-38, -66], [-32, -61], [-26, -66]]), stroke: OUTLINE, width: 3 },
        smile([-36, -46], [-24, -46], 2.5, 3),
        dot([-40, -54], 8, C.cheek),
      ],
    },
    { fills: [{ shape: polygon(starPoints([40, -92], 14, 6)), fill: C.yellow }] },
    { fills: [{ shape: polygon(starPoints([44, -46], 10, 4.5)), fill: C.yellow }] },
  ]);
}

/** A point on the curve from `a` to `c` pulled toward `b`. */
function onCurve(a: Point, b: Point, c: Point, t: number): Point {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
}

/** A kite (a chiringa, in Puerto Rico) with its tail of bows. */
function chiringa(): Plant {
  const top: Point = [0, -124];
  const right: Point = [42, -84];
  const bottom: Point = [0, -24];
  const left: Point = [-42, -84];
  const middle: Point = [0, -84];
  const tailBend: Point = [-30, 0];
  const tailEnd: Point = [14, 18];
  const bow = (at: Point, fill: string) => [
    { shape: polygon([at, add(at, [-10, -7]), add(at, [-10, 7])]), fill },
    { shape: polygon([at, add(at, [10, -7]), add(at, [10, 7])]), fill },
  ];
  return sticker([
    {
      fills: [
        { shape: polygon([top, right, middle]), fill: C.red },
        { shape: polygon([right, bottom, middle]), fill: C.yellow },
        { shape: polygon([bottom, left, middle]), fill: C.blue },
        { shape: polygon([left, top, middle]), fill: C.green },
      ],
      lines: [
        { shape: line([top, bottom]), stroke: C.brown, width: 3 },
        { shape: line([left, right]), stroke: C.brown, width: 3 },
      ],
    },
    {
      fills: [...bow(onCurve(bottom, tailBend, tailEnd, 0.4), C.pink), ...bow(onCurve(bottom, tailBend, tailEnd, 0.85), C.purple)],
      lines: [{ shape: line([bottom, tailBend, tailEnd]), stroke: OUTLINE, width: 2.6 }],
    },
  ]);
}

/** A scallop seashell. */
function concha(): Plant {
  const hinge: Point = [0, -18];
  const ribs = 7;
  const edge = (i: number, r: number) => add(hinge, turn([0, -r], -72 + (144 * i) / ribs));
  let d = `M${n(hinge[0])} ${n(hinge[1])} L${n(edge(0, 64)[0])} ${n(edge(0, 64)[1])}`;
  const points: Point[] = [hinge];
  for (let i = 0; i < ribs; i += 1) {
    const bump = edge(i + 0.5, 78);
    const next = edge(i + 1, 64);
    d += ` Q${n(bump[0])} ${n(bump[1])} ${n(next[0])} ${n(next[1])}`;
    points.push(bump, next);
  }
  const fan = pathShape(`${d} Z`, points);
  const ears = polygon([
    [-22, -6],
    [22, -6],
    [14, -24],
    [-14, -24],
  ]);
  return sticker([
    {
      fills: [
        { shape: ears, fill: '#ffb4a2' },
        { shape: fan, fill: '#ffb4a2' },
      ],
      lines: Array.from({ length: ribs }, (_, i) => ({
        shape: line([hinge, edge(i + 0.5, 66)]),
        stroke: '#e57f6e',
        width: 3,
      })),
    },
  ]);
}

/** A red balloon on a string. */
function globo(): Plant {
  return sticker([
    {
      fills: [
        { shape: ellipse([0, -86], 40, 48), fill: C.red },
        { shape: polygon([[-7, -34], [7, -34], [0, -42]]), fill: C.red },
      ],
      lines: [
        { shape: line([[-24, -104], [-28, -90], [-24, -76]]), stroke: C.white, width: 7 },
        { shape: line([[0, -34], [-14, -14], [6, 6]]), stroke: OUTLINE, width: 2.6 },
      ],
    },
  ]);
}

/** A piragua: shaved ice with fruit syrups in a paper cone. */
function piragua(): Plant {
  const cone = polygon([
    [-36, -62],
    [36, -62],
    [0, 0],
  ]);
  return sticker([
    {
      fills: [
        { shape: circle([-17, -72], 21), fill: C.pink },
        { shape: circle([17, -72], 21), fill: C.yellow },
        { shape: circle([0, -92], 21), fill: C.sky },
      ],
    },
    {
      fills: [{ shape: cone, fill: C.white }],
      lines: [
        { shape: line([[-22, -62], [4, -12]]), stroke: C.sky, width: 4 },
        { shape: line([[2, -62], [16, -34]]), stroke: C.sky, width: 4 },
        { shape: line([[24, -62], [27, -56]]), stroke: C.sky, width: 4 },
      ],
    },
  ]);
}

/** The stickers, in the book's order, which is also the order she earns them (SPEC: Rewards, Sticker book). */
export const STICKER_PICTURES = {
  sol,
  estrella,
  corazon,
  arcoiris,
  mariposa,
  coqui,
  amapola,
  pez,
  tortuga,
  mango,
  pina,
  luna,
  chiringa,
  concha,
  globo,
  piragua,
} as const;
