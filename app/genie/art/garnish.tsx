// Small things on top. A picture never shows something its dish does not list as an allergen: no nuts on a gulab
// jamun, no butter on a dosa. The menu says which ones there are, and the picture must not say otherwise.
import { arc, coriander, dash, dashes, dice, dot, each, leaf, turned, type Point } from './draw.ts';

/** Torn coriander: dark leaves with light ones on top. */
export const Coriander = ({ at, size = 3, seed = 1 }: { at: Point[]; size?: number; seed?: number }) => {
  const roll = dice(seed);
  const leaves = at.map(([x, y]) => coriander(x, y, size * (0.8 + roll() * 0.4), roll() * 360));
  return (
    <>
      <path d={leaves.join('')} fill="#1d5a27" transform="translate(.4 .7)" />
      <path d={leaves.join('')} fill="#46a03c" />
      <path d={leaves.filter((_, i) => i % 3 === 0).join('')} fill="#74c04f" />
    </>
  );
};

/** Curry leaves and mint: a pointed leaf with its rib. */
export const Leaves = ({
  at,
  length = 11,
  fat = 0.34,
  dark = '#1f5a2a',
  fill = '#3b8c3a',
  rib = '#9fd07a',
}: {
  at: [x: number, y: number, degrees: number][];
  length?: number;
  fat?: number;
  dark?: string;
  fill?: string;
  rib?: string;
}) => {
  const d = at.map(([x, y, degrees]) => leaf(x, y, length, degrees, fat)).join('');
  const ribs = at.map(([x, y, degrees]) => {
    const [dx, dy] = turned([length * 0.5, 0], degrees);
    return dash(x + dx, y + dy, length * 0.8, degrees);
  });
  return (
    <>
      <path d={d} fill="#2b1230" opacity=".25" transform="translate(.7 1.1)" />
      <path d={d} fill={fill} stroke={dark} strokeWidth=".6" />
      <path d={ribs.join('')} stroke={rib} strokeWidth=".6" />
    </>
  );
};
export const Mint = ({ at, length = 9 }: { at: [x: number, y: number, degrees: number][]; length?: number }) => (
  <Leaves at={at} length={length} fat={0.52} fill="#4fae47" dark="#2a7a34" rib="#b4e08e" />
);

/** A round slice of lemon, or half of one with `half`, that faces up. */
export const Lemon = ({
  x,
  y,
  r = 8,
  half = false,
  turn = 0,
}: {
  x: number;
  y: number;
  r?: number;
  half?: boolean;
  turn?: number;
}) => {
  const [from, to] = half ? [0, 180] : [0, 359.9];
  const spokes = half ? [30, 60, 90, 120, 150] : [0, 45, 90, 135, 180, 225, 270, 315];
  const close = half ? 'Z' : '';
  return (
    <g transform={`rotate(${turn} ${x} ${y})`}>
      <path d={arc(x, y, r, from, to) + close} fill="#2b1230" opacity=".25" transform="translate(.8 1.400)" />
      <path d={arc(x, y, r, from, to) + close} fill="#e3a90f" />
      <path d={arc(x, y, r * 0.93, from, to) + close} fill="#fff6c9" />
      <path d={arc(x, y, r * 0.78, from, to) + close} fill="#f7d633" />
      <path
        d={spokes.map(angle => dash(...along(x, y, r * 0.4, angle), r * 0.76, angle)).join('')}
        stroke="#fff6c9"
        strokeWidth={r * 0.1}
      />
    </g>
  );
};
const along = (x: number, y: number, r: number, degrees: number): Point => {
  const [dx, dy] = turned([r, 0], degrees);
  return [x + dx, y + dy];
};

/** Rings of raw red onion. */
export const OnionRings = ({ at, r = 6 }: { at: Point[]; r?: number }) => (
  <g fill="none">
    <path d={each(at, ([x, y]) => dot(x + 0.5, y + 1, r))} stroke="#2b1230" strokeWidth={r * 0.34} opacity=".2" />
    <path d={each(at, ([x, y]) => dot(x, y, r))} stroke="#a83a78" strokeWidth={r * 0.36} />
    <path d={each(at, ([x, y]) => dot(x, y, r * 0.94) + dot(x, y, r * 0.52))} stroke="#fbe3ee" strokeWidth={r * 0.2} />
    <path d={each(at, ([x, y]) => dot(x, y, r * 0.66))} stroke="#d98ab2" strokeWidth={r * 0.1} />
  </g>
);

/** A whole chilli with its stalk. */
export const Chilli = ({
  x,
  y,
  length = 20,
  turn = 0,
  red = false,
}: {
  x: number;
  y: number;
  length?: number;
  turn?: number;
  red?: boolean;
}) => {
  const [dark, fill, light] = red ? ['#7f1414', '#cf2a1e', '#ff8f73'] : ['#22631f', '#4da32f', '#b9e384'];
  const flip = Math.abs(turn) > 90 ? -1 : 1; // keeps the light on the upper side
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${length / 20} ${(length / 20) * flip})`}>
      <path
        d="M-9 -2C-2 -4 6 -2 11 4C3 4 -4 5 -9 2.400C-11 1 -11 -1 -9 -2Z"
        fill="#2b1230"
        opacity=".25"
        transform="translate(1 1.600)"
      />
      <path d="M-9 -2C-2 -4 6 -2 11 4C3 4 -4 5 -9 2.400C-11 1 -11 -1 -9 -2Z" fill={dark} />
      <path d="M-9 -2C-2 -4 6 -2 11 4C4 2.600 -3 3.600 -8.500 1.200C-10 .5 -10.500 -1 -9 -2Z" fill={fill} />
      <path d="M-7 -1C-2 -2.300 2 -1.300 5 .4" stroke={light} strokeWidth=".9" strokeLinecap="round" fill="none" />
      <path
        d="M-9.500 0C-12 -.5 -13 -2 -14.500 -4"
        stroke={red ? '#7a5a20' : '#2f6b22'}
        strokeWidth="1.700"
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
};

/** Whole cashews, curled as they are. */
export const Cashews = ({ at, size = 3 }: { at: [x: number, y: number, degrees: number][]; size?: number }) => {
  const d = at.map(([x, y, degrees]) => arc(x, y, size, degrees, degrees + 165)).join('');
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke="#a8682c" strokeWidth={size * 1.15} transform="translate(.4 .8)" />
      <path d={d} stroke="#f3cf8e" strokeWidth={size * 0.98} />
      <path d={d} stroke="#fff0cc" strokeWidth={size * 0.3} transform="translate(-.4 -.5)" />
    </g>
  );
};

/** Roasted peanuts: halves, with the little groove. */
export const Peanuts = ({ at, size = 2.4, seed = 1 }: { at: Point[]; size?: number; seed?: number }) => {
  const roll = dice(seed);
  const turns = at.map(() => roll() * 180);
  const d = at.map(([x, y], i) => dash(x, y, size * 1.1, turns[i]!)).join('');
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke="#8c4d1c" strokeWidth={size * 1.35} transform="translate(.4 .8)" />
      <path d={d} stroke="#e2a860" strokeWidth={size * 1.2} />
      <path d={d} stroke="#ffe0ac" strokeWidth={size * 0.4} transform="translate(-.4 -.5)" />
    </g>
  );
};

/** Cream poured in a spiral. */
export const Cream = ({ x, y, r, turn = 0 }: { x: number; y: number; r: number; turn?: number }) => {
  const points = [...Array(30).keys()].map((i): Point => {
    const far = r * (0.12 + (0.88 * i) / 29);
    return along(x, y, far, turn + i * 24);
  });
  const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('');
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#5a1c10" strokeWidth={r * 0.17} opacity=".3" transform="translate(.4 .8)" />
      <path d={d} stroke="#fff3dc" strokeWidth={r * 0.17} />
    </g>
  );
};

/** A pat of butter that has started to melt. */
export const Butter = ({ x, y, s = 1, turn = -14 }: { x: number; y: number; s?: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${turn})`}>
    <path
      d="M-9 2C-11 7 -4 10 2 8.500C8 10 12 6 9 1C10 -5 4 -8 -2 -7C-8 -8 -11 -3 -9 2Z"
      fill="#ffd34f"
      opacity=".75"
    />
    <path d="M-6 -3.500L4 -5.500L6.500 0L6.500 3L-3.500 5.500L-6 0Z" fill="#dba21f" />
    <path d="M-6 -3.500L4 -5.500L6.500 .2L-3.500 2.600Z" fill="#ffe892" />
    <path d="M-4.500 -2.800L2.500 -4.200" stroke="#fffbe0" strokeWidth="1.200" strokeLinecap="round" />
  </g>
);

/** Fried onions, dark and crisp: what makes a rice dish a biryani. */
export const FriedOnions = ({ at, seed = 1, size = 5 }: { at: Point[]; seed?: number; size?: number }) => (
  <g fill="none" strokeLinecap="round">
    <path d={dashes(at, size, seed, 0.6)} stroke="#4a1c0c" strokeWidth="1.900" transform="translate(.3 .7)" />
    <path d={dashes(at, size, seed, 0.6)} stroke="#96471b" strokeWidth="1.300" />
  </g>
);

/** Rings of spring onion. */
export const SpringOnion = ({ at, r = 1.5 }: { at: Point[]; r?: number }) => (
  <g fill="none">
    <path d={each(at, ([x, y]) => dot(x + 0.3, y + 0.6, r))} stroke="#23631f" strokeWidth={r * 0.75} />
    <path d={each(at, ([x, y]) => dot(x, y, r))} stroke="#8fd05a" strokeWidth={r * 0.7} />
  </g>
);

/** Tiny things in one colour: mustard seeds, cumin, oil on a gravy. */
export const Specks = ({ at, r = 0.8, fill }: { at: Point[]; r?: number; fill: string }) => (
  <path d={each(at, ([x, y], i) => dot(x, y, r * (i % 3 ? 1 : 1.5)))} fill={fill} />
);

/** Saffron or julienned ginger. */
export const Strands = ({
  at,
  stroke,
  length = 4,
  width = 0.8,
  seed = 1,
}: {
  at: Point[];
  stroke: string;
  length?: number;
  width?: number;
  seed?: number;
}) => <path d={dashes(at, length, seed, 0.5)} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" />;
