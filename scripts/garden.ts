/**
 * Draws the garden's plants (SPEC: Rewards, Garden) as SVG, from shapes
 * placed by hand in the code below: leaves, fronds, petals and bracts. Every
 * plant is our own work, under the project's license (CREDITS.md). No
 * randomness: the same code always makes the same files, which
 * `garden.test.ts` checks against the ones in `public/garden/`.
 *
 * The look follows the letters': flat bright colors, each layer of a plant
 * edged with the letters' dark outline, like a sticker. Each plant's base is
 * at the bottom center of its picture, where the scene plants it.
 *
 * `make-garden.ts` writes them; run `npm run garden` after changing this file.
 * The sticker book's stickers (`stickers.ts`) are drawn with the same kit.
 */

/** The letters' outline (`LOOK.outline` in `src/config.ts`). */
export const OUTLINE = '#1f3a5f';
/** The outline's stroke width, in the plants' own units; half of it shows outside each layer. */
const OUTLINE_WIDTH = 7;
/** Room left around each picture, so the outline isn't cut off. */
const MARGIN = 5;

export type Point = readonly [number, number];

/** A filled shape, or (with `stroke`) a line drawn on top with no outline. */
export interface Shape {
  readonly svg: string;
  readonly points: readonly Point[];
}

/** Shapes edged together with one outline around all of them, then the lines drawn on them. */
export interface Layer {
  readonly fills: readonly { readonly shape: Shape; readonly fill: string }[];
  readonly lines?: readonly { readonly shape: Shape; readonly stroke: string; readonly width: number }[];
}

export interface Plant {
  /** The picture, as an SVG document. */
  readonly svg: string;
  /** Its size, in its own units. */
  readonly width: number;
  readonly height: number;
}

/** A number for SVG: one decimal, and no "-0". */
export function n(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Turns `[x, y]` by `degrees`, clockwise on screen (y points down). */
export function turn([x, y]: Point, degrees: number): Point {
  const a = radians(degrees);
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

export function add([x, y]: Point, [dx, dy]: Point): Point {
  return [x + dx, y + dy];
}

/** The way `degrees` points: 0 is straight up, 90 to the right. */
export function times([x, y]: Point, k: number): Point {
  return [x * k, y * k];
}

export function heading(degrees: number): Point {
  return [Math.sin(radians(degrees)), -Math.cos(radians(degrees))];
}

/** The heading, in degrees, of the direction `[dx, dy]`. */
function headingOf([dx, dy]: Point): number {
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

function normalize([x, y]: Point): Point {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
}

/**
 * A path from points given around a local origin pointing up, turned to
 * `degrees` and moved to `base`. `parts` is the path: "M", "C", "Q" and "L"
 * with their points.
 */
export function localPath(base: Point, degrees: number, parts: readonly (string | Point)[]): Shape {
  const points: Point[] = [];
  const d = parts
    .map((part) => {
      if (typeof part === 'string') return part;
      const point = add(base, turn(part, degrees));
      points.push(point);
      return `${n(point[0])} ${n(point[1])}`;
    })
    .join(' ');
  return { svg: `<path d="${d} Z"/>`, points };
}

/**
 * A pointed leaf from a narrow base, widest about a third of the way out.
 * `bend` moves the tip sideways (positive to the leaf's right), for leaves
 * that curve.
 */
export function leaf(base: Point, degrees: number, length: number, width: number, bend = 0): Shape {
  const w = width / 2;
  return localPath(base, degrees, [
    'M',
    [0, 0],
    'C',
    [-w * 1.2, -length * 0.3],
    [bend - w * 0.7, -length * 0.8],
    [bend, -length],
    'C',
    [bend + w * 0.7, -length * 0.8],
    [w * 1.2, -length * 0.3],
    [0, 0],
  ]);
}

/** A leaf as wide as it is at its base, tapering to a point: a bromeliad's or a stalk. */
export function strap(base: Point, degrees: number, length: number, width: number, bend = 0): Shape {
  const w = width / 2;
  return localPath(base, degrees, [
    'M',
    [-w, 0],
    'C',
    [-w, -length * 0.45],
    [bend - w * 0.4, -length * 0.85],
    [bend, -length],
    'C',
    [bend + w * 0.4, -length * 0.85],
    [w, -length * 0.45],
    [w, 0],
  ]);
}

export function circle([x, y]: Point, r: number): Shape {
  return {
    svg: `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`,
    points: [
      [x - r, y - r],
      [x + r, y + r],
    ],
  };
}

export function ellipse([x, y]: Point, rx: number, ry: number): Shape {
  return {
    svg: `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"/>`,
    points: [
      [x - rx, y - ry],
      [x + rx, y + ry],
    ],
  };
}

/** A closed shape through the points, with straight sides. */
export function polygon(points: readonly Point[]): Shape {
  const d = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join(' ');
  return { svg: `<path d="${d} Z"/>`, points };
}

/** A line through the points, as a quadratic curve when given three. */
export function line(points: readonly Point[]): Shape {
  const [first, ...rest] = points;
  if (first === undefined) throw new Error('A line needs points');
  const d =
    rest.length === 2
      ? `M${n(first[0])} ${n(first[1])} Q${rest.map(([x, y]) => `${n(x)} ${n(y)}`).join(' ')}`
      : points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join(' ');
  return { svg: `<path d="${d}"/>`, points };
}

/** A point on the quadratic curve from `a` to `c`, pulled toward `b`, and its direction there. */
function onCurve(a: Point, b: Point, c: Point, t: number): { at: Point; along: Point } {
  const u = 1 - t;
  const at: Point = [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
  const along = normalize([2 * u * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), 2 * u * (b[1] - a[1]) + 2 * t * (c[1] - b[1])]);
  return { at, along };
}

/**
 * A frond: leaflets in pairs along a curve from `base` to `tip`, pulled
 * toward `pull`, and a small leaf at the tip. Each leaflet points out from
 * the stem, tilted `toTip` toward the tip and `droop` downward, and gets
 * shorter toward the tip by `taper`.
 */
function frond(
  base: Point,
  pull: Point,
  tip: Point,
  leaflet: { count: number; length: number; width: number; toTip: number; droop: number; taper: number },
): { leaflets: Shape[]; stem: Shape } {
  const leaflets: Shape[] = [];
  for (let i = 0; i < leaflet.count; i += 1) {
    const t = 0.14 + (0.82 * i) / (leaflet.count - 1);
    const { at, along } = onCurve(base, pull, tip, t);
    const length = leaflet.length * (1 - leaflet.taper * t);
    for (const side of [-1, 1]) {
      const out: Point = side < 0 ? [along[1], -along[0]] : [-along[1], along[0]];
      const way = normalize([
        out[0] + along[0] * leaflet.toTip,
        out[1] + along[1] * leaflet.toTip + leaflet.droop,
      ]);
      leaflets.push(leaf(at, headingOf(way), length, leaflet.width * (length / leaflet.length)));
    }
  }
  const end = onCurve(base, pull, tip, 1);
  leaflets.push(leaf(end.at, headingOf(end.along), leaflet.length * 0.45, leaflet.width * 0.6));
  return { leaflets, stem: line([base, pull, tip]) };
}

/** A hibiscus seen from the front: five round petals, a dark eye, veins and a yellow stamen. */
export function hibiscus(center: Point, r: number, petal: string, eye: string, tilt = 0): Layer {
  const petals = [0, 72, 144, 216, 288].map((degrees) =>
    circle(add(center, turn([0, -r * 0.5], degrees + tilt)), r * 0.54),
  );
  const tipOfStamen = add(center, turn([0, -r * 0.95], 40 + tilt));
  return {
    fills: [
      ...petals.map((shape) => ({ shape, fill: petal })),
      { shape: circle(center, r * 0.24), fill: eye },
      { shape: circle(tipOfStamen, r * 0.11), fill: '#ffd23f' },
    ],
    lines: [
      ...[0, 72, 144, 216, 288].map((degrees) => ({
        shape: line([center, add(center, turn([0, -r * 0.75], degrees + tilt + 36))]),
        stroke: eye,
        width: 1.6,
      })),
      { shape: line([center, tipOfStamen]), stroke: '#ffd23f', width: 3.2 },
    ],
  };
}

/** A round bush: a dark mass edged with leaves pointing out all around its top half and sides. */
function bush(center: Point, rx: number, ry: number, leafSize: number, colors: readonly string[]): Layer {
  const fills: { shape: Shape; fill: string }[] = [{ shape: ellipse(center, rx, ry), fill: colors[0] ?? '#2f7d3a' }];
  const count = 17;
  for (let i = 0; i < count; i += 1) {
    const degrees = -112 + (224 * i) / (count - 1);
    const [dx, dy] = heading(degrees);
    const rim: Point = [center[0] + dx * rx * 0.82, center[1] + dy * ry * 0.82];
    fills.push({ shape: leaf(rim, degrees, leafSize, leafSize * 0.78), fill: colors[1 + (i % 2)] ?? '#3f9a45' });
  }
  // A few leaves on its face, so it isn't flat.
  for (const [x, y, degrees] of [
    [-0.45, -0.15, -40],
    [0.05, -0.45, 10],
    [0.5, -0.05, 50],
    [-0.1, 0.25, -15],
    [0.3, 0.35, 30],
  ] as const) {
    fills.push({
      shape: leaf([center[0] + x * rx, center[1] + y * ry], degrees, leafSize * 0.8, leafSize * 0.6),
      fill: colors[2] ?? '#4caf50',
    });
  }
  return { fills };
}

/**
 * Lays out the layers, back to front, as an SVG document whose base point is
 * its bottom center. With `backing`, every shape first gets a white edge that
 * wide all around, like a sticker's die-cut paper.
 */
export function picture(base: Point, layers: readonly Layer[], { backing = 0 }: { backing?: number } = {}): Plant {
  const points = layers.flatMap((layer) => [
    ...layer.fills.flatMap(({ shape }) => shape.points),
    ...(layer.lines ?? []).flatMap(({ shape }) => shape.points),
  ]);
  const margin = MARGIN + backing;
  const reach = Math.max(...points.map(([x]) => Math.abs(x - base[0]))) + margin;
  const top = Math.min(...points.map(([, y]) => y)) - margin;
  const bottom = Math.max(base[1], ...points.map(([, y]) => y)) + margin;
  const width = Math.ceil(reach * 2);
  const height = Math.ceil(bottom - top);
  const paper =
    backing > 0
      ? [
          `<g fill="#ffffff" stroke="#ffffff" stroke-width="${OUTLINE_WIDTH + backing * 2}" stroke-linejoin="round">${layers
            .flatMap((layer) => layer.fills.map(({ shape }) => shape.svg))
            .join('')}</g>`,
        ]
      : [];
  const body = [
    ...paper,
    ...layers.map((layer) => {
      const outline = `<g fill="${OUTLINE}" stroke="${OUTLINE}" stroke-width="${OUTLINE_WIDTH}" stroke-linejoin="round">${layer.fills.map(({ shape }) => shape.svg).join('')}</g>`;
      const fills = layer.fills.map(({ shape, fill }) => shape.svg.replace(/\/>$/, ` fill="${fill}"/>`)).join('');
      const lines = (layer.lines ?? [])
        .map(({ shape, stroke, width: w }) =>
          shape.svg.replace(/\/>$/, ` fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`),
        )
        .join('');
      return outline + fills + lines;
    }),
  ].join('\n');
  const viewBox = `${n(base[0] - width / 2)} ${n(top)} ${width} ${height}`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">\n${body}\n</svg>\n`,
    width,
    height,
  };
}

const GREEN = { dark: '#2f7d3a', mid: '#3f9a45', leaf: '#4caf50', light: '#66bb6a', lime: '#8bc34a', rib: '#2a6b31' };

/** A fern: arching fronds of paired leaflets. */
function helecho(): Plant {
  const base: Point = [0, 0];
  const fronds = [-72, -48, -24, 0, 24, 48, 72].map((degrees, i) => {
    const length = [100, 120, 132, 138, 132, 120, 100][i] ?? 120;
    const pull = add(base, times(heading(degrees * 0.75), length * 0.62));
    const tipWay = heading(degrees * 1.22);
    const tip: Point = [tipWay[0] * length, tipWay[1] * length + length * 0.12 * Math.abs(Math.sin(radians(degrees)))];
    return { i, ...frond(base, pull, tip, { count: 9, length: 26, width: 12, toTip: 0.7, droop: 0, taper: 0.7 }) };
  });
  return picture(base, [
    {
      fills: fronds.flatMap(({ i, leaflets }) =>
        leaflets.map((shape) => ({ shape, fill: i % 2 === 0 ? '#5cb85c' : GREEN.mid })),
      ),
      lines: fronds.map(({ stem }) => ({ shape: stem, stroke: GREEN.rib, width: 2.6 })),
    },
  ]);
}

/** A bromeliad: a rosette of stiff leaves round a red star of bracts, where the coquí will live. */
function bromelia(): Plant {
  const base: Point = [0, 0];
  const leaves = (angles: readonly number[], lengths: readonly number[]) =>
    angles.map((degrees, i) => ({
      shape: strap(base, degrees, lengths[i] ?? 100, 24, Math.sign(degrees) * (lengths[i] ?? 100) * 0.2),
      fill: i % 2 === 0 ? '#4c9f50' : '#6cbf5b',
    }));
  const bracts = (center: Point, angles: readonly number[], length: number, fill: string) =>
    angles.map((degrees) => ({ shape: leaf(center, degrees, length, length * 0.42), fill }));
  const star: Point = [0, -70];
  return picture(base, [
    { fills: leaves([-34, -12, 12, 34], [118, 128, 126, 116]) },
    { fills: [{ shape: strap(base, 0, 72, 12), fill: GREEN.lime }] },
    {
      fills: [
        ...bracts(star, [-78, -50, -24, 0, 24, 50, 78], 40, '#e8333a'),
        ...bracts(add(star, [0, -8]), [-40, -14, 12, 38], 30, '#ff5a4f'),
      ],
      lines: [-40, -14, 12, 38].map((degrees) => ({
        shape: line([add(add(star, [0, -8]), turn([0, -24], degrees)), add(add(star, [0, -8]), turn([0, -29], degrees))]),
        stroke: '#ffd23f',
        width: 4,
      })),
    },
    { fills: leaves([-80, -58, -22, 22, 58, 80], [74, 98, 66, 64, 96, 72]) },
  ]);
}

/** Amapola: a hibiscus bush with big pink-red flowers. */
function amapola(): Plant {
  const base: Point = [0, 0];
  return picture(base, [
    { fills: [{ shape: strap(base, 0, 30, 12), fill: '#8b5a3c' }] },
    bush([0, -52], 78, 48, 30, [GREEN.dark, GREEN.mid, GREEN.leaf]),
    hibiscus([-40, -62], 27, '#ff4f6d', '#c2185b', -10),
    hibiscus([38, -72], 25, '#ff4f6d', '#c2185b', 15),
    hibiscus([2, -98], 23, '#ff6f87', '#c2185b', 0),
  ]);
}

/** Trinitaria (bougainvillea): a wide bush covered in magenta bracts. */
function trinitaria(): Plant {
  const base: Point = [0, 0];
  const clusters: readonly Point[] = [
    [-62, -40],
    [-36, -66],
    [-2, -80],
    [34, -70],
    [64, -44],
    [-44, -22],
    [-8, -48],
    [26, -34],
    [72, -16],
    [-76, -12],
  ];
  return picture(base, [
    { fills: [{ shape: strap(base, 0, 24, 12), fill: '#8b5a3c' }] },
    bush([0, -44], 86, 42, 26, ['#2a7034', '#358a3d', '#43a047']),
    {
      fills: clusters.flatMap((center, i) =>
        [0, 120, 240].map((degrees) => ({
          shape: leaf(center, degrees + i * 17, 15, 15),
          fill: i % 3 === 0 ? '#f0509e' : '#d81b8c',
        })),
      ),
      lines: clusters.map((center) => ({ shape: line([center, add(center, [0.1, 0])]), stroke: '#fff3c4', width: 4 })),
    },
  ]);
}

/** Flor de maga: a small tree with deep red, cup-shaped flowers. */
function florDeMaga(): Plant {
  const base: Point = [0, 0];
  const flower = (center: Point, degrees: number) => [
    { shape: leaf(center, degrees - 34, 26, 20), fill: '#c62828' },
    { shape: leaf(center, degrees + 34, 26, 20), fill: '#c62828' },
    { shape: leaf(center, degrees, 28, 22), fill: '#ef3b36' },
  ];
  const flowers: readonly [Point, number][] = [
    [[-48, -128], -20],
    [[0, -170], 0],
    [[46, -146], 18],
    [[20, -104], 6],
    [[-22, -92], -8],
  ];
  return picture(base, [
    {
      fills: [
        { shape: strap(base, 0, 110, 17, 3), fill: '#8b5a3c' },
        { shape: strap([1, -76], -40, 52, 8, -4), fill: '#8b5a3c' },
        { shape: strap([2, -86], 36, 50, 8, 4), fill: '#8b5a3c' },
      ],
    },
    bush([0, -136], 84, 62, 32, [GREEN.dark, GREEN.mid, GREEN.leaf]),
    {
      fills: flowers.flatMap(([center, degrees]) => flower(center, degrees)),
      lines: flowers.map(([center]) => ({ shape: line([center, add(center, [0, 3])]), stroke: '#4a7a2b', width: 6 })),
    },
  ]);
}

/** Heliconia: tall paddle leaves and a stalk of red and yellow bracts, like a lobster's claws. */
function heliconia(): Plant {
  const base: Point = [0, 0];
  const paddle = (from: Point, to: Point, degrees: number, length: number, width: number, bend: number, fill: string) => {
    const tip = add(to, turn([bend, -length], degrees));
    return {
      fills: [
        { shape: strap(from, headingOf([to[0] - from[0], to[1] - from[1]]), Math.hypot(to[0] - from[0], to[1] - from[1]), 7), fill: GREEN.mid },
        { shape: leaf(to, degrees, length, width, bend), fill },
      ],
      lines: [{ shape: line([to, add(to, turn([bend * 0.3, -length * 0.55], degrees)), tip]), stroke: GREEN.rib, width: 2.4 }],
    };
  };
  const bracts = [
    [-1, -40, 46],
    [1, -68, 42],
    [-1, -96, 38],
    [1, -122, 33],
    [-1, -146, 27],
  ] as const;
  return picture(base, [
    paddle([-6, 0], [-52, -104], -26, 104, 44, -14, GREEN.light),
    paddle([6, 0], [50, -96], 24, 110, 46, 14, GREEN.leaf),
    {
      fills: [
        { shape: strap(base, 1, 178, 7), fill: GREEN.lime },
        { shape: leaf([1, -166], 0, 22, 12), fill: '#e53935' },
        ...bracts.map(([side, y, size]) => ({
          shape: leaf([0, y], side * 58, size, size * 0.42, -side * size * 0.28),
          fill: '#e53935',
        })),
      ],
      lines: bracts.map(([side, y, size]) => ({
        shape: line([add([0, y], turn([0, -size * 0.55], side * 52)), add([0, y], turn([-side * size * 0.1, -size * 0.95], side * 58))]),
        stroke: '#ffcc33',
        width: 4,
      })),
    },
  ]);
}

/** Plátano: a banana plant, with long arching leaves and a hanging bunch. */
function platano(): Plant {
  const base: Point = [0, 0];
  const crown: Point = [0, -128];
  const bananaLeaf = (degrees: number, length: number, fill: string) => {
    const bend = Math.sign(degrees) * length * 0.32;
    return {
      shape: leaf(crown, degrees, length, 62, bend),
      fill,
      rib: line([crown, add(crown, turn([bend * 0.2, -length * 0.55], degrees)), add(crown, turn([bend, -length], degrees))]),
    };
  };
  const back = [bananaLeaf(-34, 124, '#58ad40'), bananaLeaf(32, 122, '#58ad40'), bananaLeaf(-4, 112, '#6cc04a')];
  const front = [bananaLeaf(-70, 106, '#6cc04a'), bananaLeaf(68, 104, '#6cc04a')];
  const bunch: Point = [30, -104];
  return picture(base, [
    { fills: back.map(({ shape, fill }) => ({ shape, fill })), lines: back.map(({ rib }) => ({ shape: rib, stroke: '#3f7f2e', width: 2.4 })) },
    {
      fills: [{ shape: polygon([[-14, 0], [14, 0], [8, -132], [-8, -132]]), fill: '#7aa84a' }],
      lines: [
        { shape: line([[-6, -8], [-3, -120]]), stroke: '#5d8a36', width: 2 },
        { shape: line([[6, -10], [4, -110]]), stroke: '#5d8a36', width: 2 },
      ],
    },
    {
      fills: [
        { shape: strap(add(bunch, [0, 44]), 180, 26, 22), fill: '#8e3a6b' },
        ...[-64, -32, 0, 32, 64, -48, 16, 48].map((degrees, i) => ({
          shape: leaf(add(bunch, [((i % 3) - 1) * 7, 4 + i * 4]), degrees, 28, 11, Math.sign(degrees) * -6),
          fill: i % 2 === 0 ? '#c5d93a' : '#b2cc2e',
        })),
      ],
      lines: [{ shape: line([add(crown, [4, 4]), add(bunch, [-2, -10]), add(bunch, [0, 40])]), stroke: '#5d8a36', width: 3.5 }],
    },
    { fills: front.map(({ shape, fill }) => ({ shape, fill })), lines: front.map(({ rib }) => ({ shape: rib, stroke: '#3f7f2e', width: 2.4 })) },
  ]);
}

/** Palma: a coconut palm, its trunk leaning a little, with drooping fronds and coconuts. */
function palma(): Plant {
  const base: Point = [0, 0];
  const trunkPull: Point = [-14, -110];
  const crown: Point = [18, -208];
  const left: Point[] = [];
  const right: Point[] = [];
  const rings: { shape: Shape; stroke: string; width: number }[] = [];
  for (let i = 0; i <= 12; i += 1) {
    const t = i / 12;
    const { at, along } = onCurve(base, trunkPull, crown, t);
    const half = 10 - 4 * t;
    const across: Point = [-along[1] * half, along[0] * half];
    left.push(add(at, [-across[0], -across[1]]));
    right.push(add(at, across));
    if (i > 0 && i < 12) rings.push({ shape: line([add(at, [-across[0], -across[1]]), add(at, across)]), stroke: '#7a5a40', width: 2 });
  }
  const fronds = [-112, -72, -34, 4, 40, 76, 114].map((degrees, i) => {
    const length = [128, 142, 124, 104, 122, 140, 126][i] ?? 130;
    const pull = add(crown, add(turn([0, -length * 0.55], degrees * 0.75), [0, -length * 0.22]));
    const way = heading(degrees);
    const tip: Point = [crown[0] + way[0] * length, crown[1] + way[1] * length + length * 0.45 * Math.abs(Math.sin(radians(degrees)))];
    return { i, ...frond(crown, pull, tip, { count: 12, length: 34, width: 7, toTip: 0.3, droop: 0.9, taper: 0.5 }) };
  });
  return picture(base, [
    { fills: [{ shape: polygon([...left, ...right.reverse()]), fill: '#b08968' }], lines: rings },
    { fills: [[-9, 8], [9, 9], [0, 16]].map(([x, y]) => ({ shape: circle(add(crown, [x ?? 0, y ?? 0]), 9), fill: '#7a5230' })) },
    {
      fills: fronds.flatMap(({ i, leaflets }) => leaflets.map((shape) => ({ shape, fill: i % 2 === 0 ? GREEN.mid : '#2f8a3a' }))),
      lines: fronds.map(({ stem }) => ({ shape: stem, stroke: GREEN.rib, width: 2.6 })),
    },
  ]);
}

/** The plants, in the order she grows them: one more each level (SPEC: Rewards, Garden). */
export const PLANTS = {
  helecho,
  bromelia,
  amapola,
  trinitaria,
  florDeMaga,
  heliconia,
  platano,
  palma,
} as const;

export type PlantName = keyof typeof PLANTS;

/** The coquí's colors: a warm brown frog with a cream belly and big golden eyes. */
const COQUI_COLOR = { body: '#c4935f', legs: '#a8794a', belly: '#f2dfb8', eye: '#e8b13a', pupil: '#1f2a33', line: '#6d4426', cheek: '#f0a08a', sac: '#f7ead0', mouth: '#8a2f3c', tongue: '#ff7d92' };

export type CoquiFace = 'open' | 'up' | 'side' | 'singing' | 'eating' | 'yum';

/**
 * The coquí, Puerto Rico's little tree frog, sitting and facing her: big
 * golden eyes, a cream belly and round toe pads. `face` is how it looks:
 * open (sitting, smiling), up (looking up at the clouds), side (smiling, its
 * eyes turned to its right, the way it's hopping; the game mirrors it for a
 * hop to the left), singing (eyes shut, its throat puffed out in a bubble),
 * eating (looking up, its mouth wide open for its tongue) or yum (eyes shut,
 * a big smile, licking its lips).
 */
export function coquiPicture(face: CoquiFace, options: { backing?: number } = {}): Plant {
  return picture([0, 0], coquiLayers(face), options);
}

function coquiLayers(face: CoquiFace): readonly Layer[] {
  const c = COQUI_COLOR;
  const toes = (points: readonly Point[]) => points.map((point) => ({ shape: circle(point, 4.2), fill: c.legs }));
  const eyes: readonly Point[] = [
    [-20, -80],
    [20, -80],
  ];
  const eyesShut = face === 'singing' || face === 'yum';
  const pupilY = face === 'up' || face === 'eating' ? -86 : -80;
  /** How far the pupils turn across: to the coquí's right (our right) when it looks the way it hops. */
  const pupilX = face === 'side' ? 5 : 0;
  return [
    {
      fills: [
        { shape: ellipse([-30, -15], 20, 14), fill: c.legs },
        { shape: ellipse([30, -15], 20, 14), fill: c.legs },
        { shape: strap([-40, -6], -78, 18, 9), fill: c.legs },
        { shape: strap([40, -6], 78, 18, 9), fill: c.legs },
        ...toes([
          [-60, -4],
          [-53, 0],
          [-45, 1],
          [60, -4],
          [53, 0],
          [45, 1],
        ]),
      ],
    },
    {
      fills: [
        { shape: ellipse([0, -32], 30, 26), fill: c.body },
        { shape: ellipse([0, -27], 18, 17), fill: c.belly },
      ],
    },
    {
      fills: [
        { shape: strap([-15, -27], 192, 25, 10), fill: c.body },
        { shape: strap([15, -27], 168, 25, 10), fill: c.body },
        ...toes([
          [-23, -2],
          [-16, 1],
          [-9, -1],
          [23, -2],
          [16, 1],
          [9, -1],
        ]),
      ],
    },
    {
      fills: [{ shape: ellipse([0, -62], 34, 22), fill: c.body }],
      lines: [
        { shape: line([[-25, -58], [-25, -58.1]]), stroke: c.cheek, width: 9 },
        { shape: line([[25, -58], [25, -58.1]]), stroke: c.cheek, width: 9 },
        ...(face === 'open' || face === 'side'
          ? [{ shape: line([[-14, -55], [0, -49], [14, -55]]), stroke: c.line, width: 2.6 }]
          : face === 'up'
            ? [{ shape: line([[0, -53], [0, -53.1]]), stroke: c.line, width: 6 }]
            : face === 'eating'
              ? [
                  { shape: line([[-4, -52], [4, -52]]), stroke: c.line, width: 19 },
                  { shape: line([[-4, -52], [4, -52]]), stroke: c.mouth, width: 14 },
                ]
              : face === 'yum'
                ? [
                    { shape: line([[8, -50], [8.5, -47]]), stroke: c.line, width: 13 },
                    { shape: line([[8, -50], [8.5, -47]]), stroke: c.tongue, width: 8 },
                    { shape: line([[-19, -57], [0, -49], [19, -57]]), stroke: c.line, width: 3.2 },
                  ]
                : []),
      ],
    },
    ...(face === 'singing'
      ? [
          {
            fills: [{ shape: circle([0, -45], 17), fill: c.sac }],
            lines: [{ shape: line([[-7, -52], [-3, -55]]), stroke: '#ffffff', width: 3.5 }],
          },
        ]
      : []),
    {
      fills: eyes.map((eye) => ({ shape: circle(eye, 12), fill: eyesShut ? c.body : c.eye })),
      lines:
        eyesShut
          ? eyes.map(([x, y]) => ({ shape: line([[x - 7, y + 2], [x, y - 5], [x + 7, y + 2]]), stroke: c.line, width: 3 }))
          : eyes.flatMap(([eyeX]) => {
              const x = eyeX + pupilX;
              return [
                { shape: line([[x - 3.5, pupilY], [x + 3.5, pupilY]]), stroke: c.pupil, width: 7 },
                { shape: line([[x + 3, pupilY - 3], [x + 3, pupilY - 3.1]]), stroke: '#ffffff', width: 3.5 },
              ];
            }),
    },
  ];
}

/** The coquí, who lives in the bromeliad (SPEC: Rewards, Coquí), in each of its looks. */
export const COQUI = {
  coqui: () => coquiPicture('open'),
  coquiLooksUp: () => coquiPicture('up'),
  coquiLooksSide: () => coquiPicture('side'),
  coquiSings: () => coquiPicture('singing'),
  coquiEats: () => coquiPicture('eating'),
  coquiYum: () => coquiPicture('yum'),
} as const;

export type CoquiLook = keyof typeof COQUI;

/**
 * A butterfly from above, its wings open: a caught letter turns into one
 * (SPEC: Rewards, Fancy hits). Its wings are white and pale gray, since the
 * game tints the picture with the letter's color.
 */
function mariposa(): Plant {
  const body: Point = [0, -40];
  return picture([0, 0], [
    {
      fills: [
        { shape: leaf(body, -128, 44, 44), fill: '#dcdcdc' },
        { shape: leaf(body, 128, 44, 44), fill: '#dcdcdc' },
        { shape: leaf(body, -52, 62, 58), fill: '#ffffff' },
        { shape: leaf(body, 52, 62, 58), fill: '#ffffff' },
      ],
      lines: [
        { shape: line([[-34, -62], [-34, -62.1]]), stroke: '#bdbdbd', width: 15 },
        { shape: line([[34, -62], [34, -62.1]]), stroke: '#bdbdbd', width: 15 },
      ],
    },
    {
      fills: [{ shape: ellipse(body, 6, 28), fill: '#6b5a52' }],
      lines: [
        { shape: line([[-3, -66], [-7, -80], [-15, -86]]), stroke: OUTLINE, width: 5 },
        { shape: line([[3, -66], [7, -80], [15, -86]]), stroke: OUTLINE, width: 5 },
      ],
    },
  ]);
}

/**
 * A cotorra, Puerto Rico's own green parrot, flying to the right (SPEC:
 * Rewards, Cheer every 10 hits): a red forehead, a white ring round its eye,
 * and blue in its wings, which are `up` or down. Both pictures are the same
 * size, so the game can swap them.
 */
function cotorra(up: boolean): Plant {
  const wing: Point = [2, -56];
  /** Nothing drawn, only the room both pictures take. */
  const room: Shape = { svg: '', points: [[-74, -122], [64, 0]] };
  return picture([0, 0], [
    { fills: [{ shape: room, fill: 'none' }, { shape: strap([-20, -52], 262, 50, 20), fill: '#2f8f3e' }] },
    {
      fills: [
        { shape: leaf([44, -66], 118, 18, 17), fill: '#f2d6a2' },
        { shape: ellipse([0, -54], 34, 17), fill: '#4fbf4a' },
        { shape: circle([34, -66], 16), fill: '#4fbf4a' },
      ],
      lines: [
        { shape: line([[45, -73], [46, -69]]), stroke: '#ef3b36', width: 8 },
        { shape: line([[36, -68], [36, -68.1]]), stroke: '#ffffff', width: 12 },
        { shape: line([[37, -68], [37, -68.1]]), stroke: '#1f2a33', width: 7 },
      ],
    },
    {
      fills: [
        { shape: leaf(wing, up ? -28 : 208, up ? 62 : 52, 34), fill: '#3f7fe0' },
        { shape: leaf(wing, up ? -16 : 196, up ? 48 : 40, 34), fill: '#3aa845' },
      ],
    },
  ]);
}

/**
 * A coquí in the level-up's parranda, singing under a pava (the jíbaro's
 * straw hat), with its instrument: maracas, a güiro and its scraper, or a
 * pandereta, the plena's hand drum.
 */
function parrandero(instrument: 'maracas' | 'guiro' | 'pandereta'): Plant {
  const c = COQUI_COLOR;
  const wood = '#8a5a32';
  const hand = (at: Point) => ({ shape: circle(at, 6), fill: c.legs });
  const held: Record<typeof instrument, readonly Layer[]> = {
    maracas: [
      {
        fills: [-1, 1].flatMap((side) => [
          { shape: strap([side * 22, -30], side * 62, 30, 10), fill: c.body },
          { shape: strap([side * 46, -38], side * 12, 34, 7), fill: wood },
          { shape: ellipse([side * 52, -74], 12, 15), fill: side < 0 ? '#ef3b36' : '#ffd23f' },
          hand([side * 46, -42]),
        ]),
        lines: [-1, 1].map((side) => ({
          shape: line([[side * 52 - 9, -74], [side * 52 + 9, -74]]),
          stroke: side < 0 ? '#ffd23f' : '#ef3b36',
          width: 4,
        })),
      },
    ],
    guiro: [
      {
        fills: [{ shape: ellipse([-4, -24], 36, 12), fill: '#c98a45' }],
        lines: [-26, -18, -10, -2, 6, 14].map((x) => ({ shape: line([[x, -31], [x, -17]]), stroke: wood, width: 2.6 })),
      },
      { fills: [{ shape: strap([26, -52], 212, 34, 6), fill: '#f2dfb8' }, hand([26, -50]), hand([-36, -22])] },
    ],
    pandereta: [
      {
        fills: [
          { shape: circle([30, -34], 23), fill: '#ef3b36' },
          { shape: circle([30, -34], 16), fill: '#fff6e0' },
          hand([12, -18]),
          hand([24, -36]),
        ],
        lines: [-60, 0, 60, 120, 180, 240].map((degrees) => {
          const at = add([30, -34], turn([0, -19.5], degrees));
          return { shape: line([at, add(at, [0, -0.1])]), stroke: '#ffd23f', width: 5 };
        }),
      },
    ],
  };
  const pava: Layer = {
    fills: [
      { shape: ellipse([0, -106], 21, 15), fill: '#f0cf7a' },
      { shape: ellipse([0, -95], 44, 8), fill: '#f7dd94' },
    ],
    lines: [{ shape: line([[-19, -103], [0, -99], [19, -103]]), stroke: '#ef3b36', width: 5 }],
  };
  return picture([0, 0], [...coquiLayers('singing'), ...held[instrument], pava]);
}

/** Every picture `npm run garden` writes, by file name. */
export const PICTURES = { ...PLANTS, ...COQUI, mariposa, cotorraUp: () => cotorra(true), cotorraDown: () => cotorra(false), parrandaMaracas: () => parrandero('maracas'), parrandaGuiro: () => parrandero('guiro'), parrandaPandereta: () => parrandero('pandereta') } as const;
