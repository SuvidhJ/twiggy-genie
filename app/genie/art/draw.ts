// Path strings for the pictures of dishes. A plate of rice is a hundred grains, so grains, peas and leaves share one
// path each: the picture stays under about a hundred elements, and a page can hold sixty of them.
export type Point = [x: number, y: number, turn?: number];

/** Places given by hand: "40 36, 55 50 -20" is a point, and a point with a turn in degrees. */
export const spots = (text: string) => text.split(', ').map(spot => spot.split(' ').map(Number) as Point);

const round = (value: number) => Math.round(value * 10) / 10;
/** Sines differ in the last digit from one browser to the next, and React wants the server's numbers back. */
const same = (value: number) => Math.round(value * 1000) / 1000;
const at = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** The same numbers for the same seed, so the server and the browser draw the same grains. */
export function dice(seed: number) {
  let state = seed * 7919 + 17;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

export function turned([x, y]: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return [same(x * Math.cos(angle) - y * Math.sin(angle)), same(x * Math.sin(angle) + y * Math.cos(angle))];
}

/** Points spread evenly over an oval, like the seeds of a sunflower, but not as neat. */
export function scatter(count: number, x: number, y: number, rx: number, ry = rx, seed = 1): Point[] {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, i) => {
    const far = Math.sqrt((i + 0.2 + roll() * 0.6) / count);
    const angle = i * 2.39996 + roll() * 0.9 + seed;
    return [same(x + rx * far * Math.cos(angle)), same(y + ry * far * Math.sin(angle))];
  });
}

/** A closed curve that rounds off the corners of these points. */
export function smooth(points: Point[]) {
  const middle = (i: number): Point => {
    const [a, b] = [points[i % points.length]!, points[(i + 1) % points.length]!];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  return `M${at(middle(points.length - 1))}${points.map((point, i) => `Q${at(point)} ${at(middle(i))}`).join('')}Z`;
}

/** Places a small shape, drawn around 0 0, at many points: one path. */
export const each = (points: Point[], shape: (point: Point, i: number) => string) => points.map(shape).join('');

export const dot = (x: number, y: number, rx: number, ry = rx) =>
  `M${at([x - rx, y])}a${round(rx)} ${round(ry)} 0 1 0 ${round(2 * rx)} 0a${round(rx)} ${round(ry)} 0 1 0 ${round(-2 * rx)} 0Z`;

/** An uneven round: a piece of meat, a ladle of gravy, the edge of a pile. */
export function blob(x: number, y: number, rx: number, ry = rx, seed = 1, rough = 0.12, corners = 10) {
  const roll = dice(seed);
  return smooth(
    Array.from({ length: corners }, (_, i) => {
      const angle = (i / corners) * 2 * Math.PI;
      const far = 1.06 + (roll() - 0.5) * 2 * rough;
      return [x + rx * far * Math.cos(angle), y + ry * far * Math.sin(angle)];
    }),
  );
}

/** A box with soft corners. */
export function box(x: number, y: number, width: number, height: number, degrees = 0, soft = 0.22) {
  const [w, h] = [width / 2, height / 2];
  const cut = Math.min(w, h) * 2 * soft;
  const corner = (cx: number, cy: number): [Point, Point, Point] => {
    const [toX, toY] = [Math.sign(cx) * cut, Math.sign(cy) * cut];
    // Clockwise: the corners at the top left and the bottom right are entered from the side.
    return cx * cy > 0
      ? [
          [cx, cy - toY],
          [cx, cy],
          [cx - toX, cy],
        ]
      : [
          [cx - toX, cy],
          [cx, cy],
          [cx, cy - toY],
        ];
  };
  const place = (point: Point): Point => {
    const [dx, dy] = turned(point, degrees);
    return [x + dx, y + dy];
  };
  const corners = [corner(-w, -h), corner(w, -h), corner(w, h), corner(-w, h)].map(
    ([from, edge, to]) => `${at(place(from))}Q${at(place(edge))} ${at(place(to))}`,
  );
  return `M${corners.join('L')}Z`;
}

/** A leaf with a pointed tip, starting at x y. */
export function leaf(x: number, y: number, length: number, degrees: number, fat = 0.34) {
  const place = (along: number, aside: number) => {
    const [dx, dy] = turned([along * length, aside * length], degrees);
    return at([x + dx, y + dy]);
  };
  return `M${place(0, 0)}C${place(0.25, -fat)} ${place(0.7, -fat)} ${place(1, 0)}C${place(0.7, fat)} ${place(0.25, fat)} ${place(0, 0)}Z`;
}

/** A short line at an angle: a grain of rice, a caraway seed, a chopped stalk. Draw it with a round stroke. */
export function dash(x: number, y: number, length: number, degrees: number, bend = 0) {
  const [dx, dy] = turned([length, 0], degrees);
  const [bx, by] = turned([length / 2, bend * length], degrees);
  const start = `M${at([x - dx / 2, y - dy / 2])}`;
  return bend ? `${start}q${at([bx, by])} ${at([dx, dy])}` : `${start}l${at([dx, dy])}`;
}

export const dashes = (points: Point[], length: number, seed = 1, bend = 0) => {
  const roll = dice(seed);
  return each(points, ([x, y]) => dash(x, y, length * (0.8 + roll() * 0.4), roll() * 180, bend * (roll() - 0.5) * 2));
};

/** A part of a circle, clockwise from one angle to the other. Up is -90. */
export function arc(x: number, y: number, r: number, from: number, to: number, ry = r) {
  const point = (degrees: number): Point => {
    const angle = (degrees * Math.PI) / 180;
    return [x + r * Math.cos(angle), y + ry * Math.sin(angle)];
  };
  return `M${at(point(from))}A${round(r)} ${round(ry)} 0 ${to - from > 180 ? 1 : 0} 1 ${at(point(to))}`;
}

/** A slice of a circle, like a wedge of cake. */
export const slice = (x: number, y: number, r: number, from: number, to: number) =>
  `${arc(x, y, r, from, to)}L${at([x, y])}Z`;

// The outline of a coriander leaf: three lobes with teeth.
const CORIANDER: Point[] = [
  [0, 0.15],
  [-0.5, 0.35],
  [-0.62, 0],
  [-1.05, -0.1],
  [-0.72, -0.42],
  [-0.8, -0.82],
  [-0.38, -0.66],
  [0, -1.2],
  [0.38, -0.66],
  [0.8, -0.82],
  [0.72, -0.42],
  [1.05, -0.1],
  [0.62, 0],
  [0.5, 0.35],
];
export const coriander = (x: number, y: number, size: number, degrees: number) =>
  smooth(
    CORIANDER.map(([px, py]) => {
      const [dx, dy] = turned([px * size, py * size], degrees);
      return [x + dx, y + dy];
    }),
  );
