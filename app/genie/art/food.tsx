// Food that many dishes share. Everything has a shade below, its own colour, and light from the top left.
import type { ReactNode } from 'react';
import { arc, blob, box, dash, dashes, dice, dot, each, scatter, spots, turned, type Point } from './draw.ts';

export type Tones = { shade: string; fill: string; light: string };

/** One round-ish thing with volume: the same outline three times, smaller and brighter towards the light. */
export const Lump = ({
  d,
  x,
  y,
  shade,
  fill,
  light,
  lift = 1.2,
}: Tones & { d: string; x: number; y: number; lift?: number }) => {
  const nearer = (scale: number, by: number) =>
    `translate(${(x * (1 - scale) - by).toFixed(2)} ${(y * (1 - scale) - by * 1.2).toFixed(2)}) scale(${scale})`;
  return (
    <>
      <path d={d} fill="#2b1230" opacity=".28" transform={`translate(${lift * 0.7} ${lift * 1.3})`} />
      <path d={d} fill={shade} />
      <path d={d} fill={fill} transform={nearer(0.88, 0.5)} />
      <path d={d} fill={light} transform={nearer(0.36, 1.7)} opacity=".6" />
    </>
  );
};

/** A smooth ball: gulab jamun, a manchurian, a puri. */
export const Ball = ({ x, y, r, shade, fill, light }: Tones & { x: number; y: number; r: number }) => (
  <>
    <ellipse cx={x + r * 0.12} cy={y + r * 0.22} rx={r} ry={r} fill="#2b1230" opacity=".28" />
    <circle cx={x} cy={y} r={r} fill={shade} />
    <circle cx={x - r * 0.08} cy={y - r * 0.1} r={r * 0.87} fill={fill} />
    <ellipse
      cx={x - r * 0.34}
      cy={y - r * 0.42}
      rx={r * 0.32}
      ry={r * 0.2}
      fill={light}
      transform={`rotate(-38 ${x - r * 0.34} ${y - r * 0.42})`}
    />
  </>
);

/** Small round things, all in one: peas, chickpeas, boondi. */
export const Beads = ({ at, r, shade, fill, light }: Tones & { at: Point[]; r: number }) => (
  <>
    <path d={each(at, ([x, y]) => dot(x + 0.2, y + 0.4, r))} fill={shade} />
    <path d={each(at, ([x, y]) => dot(x - r * 0.08, y - r * 0.1, r * 0.84))} fill={fill} />
    <path d={each(at, ([x, y]) => dot(x - r * 0.3, y - r * 0.36, r * 0.27))} fill={light} />
  </>
);
export const PEAS: Tones = { shade: '#2f6b22', fill: '#6fb63a', light: '#d3f09a' };

/** Little dice: carrot, capsicum, tomato, potato. */
export const Dice = ({
  at,
  size,
  shade,
  fill,
  seed = 1,
}: {
  at: Point[];
  size: number;
  shade: string;
  fill: string;
  seed?: number;
}) => {
  const roll = dice(seed);
  const turns = at.map(() => roll() * 90);
  return (
    <>
      <path d={each(at, ([x, y], i) => box(x + size * 0.1, y + size * 0.26, size, size, turns[i]))} fill={shade} />
      <path d={each(at, ([x, y], i) => box(x, y, size, size, turns[i]))} fill={fill} />
    </>
  );
};

/** Rice, grain by grain. Each colour is laid over the last, and every grain has its own shadow. */
export const Rice = ({
  x,
  y,
  rx,
  ry = rx,
  base,
  shade,
  grains,
  length = 4.6,
  width = 1.5,
  seed = 1,
}: {
  x: number;
  y: number;
  rx: number;
  ry?: number;
  base: string;
  shade: string;
  grains: [count: number, colour: string][];
  length?: number;
  width?: number;
  seed?: number;
}) => (
  <>
    <path d={blob(x, y, rx, ry, seed, 0.03, 16)} fill={shade} transform="translate(.5 1.2)" />
    <path d={blob(x, y, rx, ry, seed, 0.03, 16)} fill={base} />
    <g fill="none" strokeLinecap="round" strokeWidth={width}>
      {grains.map(([count, colour], i) => {
        const d = dashes(scatter(count, x, y, rx * 0.98, ry * 0.98, seed + i * 5), length, seed + i, 0.12);
        return (
          <g key={colour}>
            <path d={d} stroke={shade} transform="translate(.4 .8)" />
            <path d={d} stroke={colour} />
          </g>
        );
      })}
    </g>
  </>
);

/** A bowlful of gravy: a dark edge, a slow swirl, oil on top and one gleam. */
export const Gravy = ({
  x = 50,
  y = 50,
  r,
  edge,
  fill,
  light,
  oil,
  seed = 1,
}: {
  x?: number;
  y?: number;
  r: number;
  edge: string;
  fill: string;
  light: string;
  oil?: string;
  seed?: number;
}) => (
  <>
    <circle cx={x} cy={y} r={r} fill={edge} />
    <path d={blob(x + r * 0.02, y + r * 0.05, r * 0.91, r * 0.9, seed, 0.03)} fill={fill} />
    <path
      d={`${arc(x, y, r * 0.72, 20, 95)}${arc(x, y, r * 0.52, 150, 250)}${arc(x + r * 0.1, y, r * 0.3, -60, 60)}`}
      fill="none"
      stroke={light}
      strokeWidth={r * 0.09}
      strokeLinecap="round"
      opacity=".55"
    />
    {oil && (
      <path
        d={each(scatter(16, x, y, r * 0.84, r * 0.84, seed), ([ox, oy], i) => dot(ox, oy, r * (i % 4 ? 0.035 : 0.06)))}
        fill={oil}
      />
    )}
    <path
      d={arc(x, y, r * 0.86, 195, 250)}
      fill="none"
      stroke="#fff"
      strokeWidth={r * 0.06}
      strokeLinecap="round"
      opacity=".5"
    />
  </>
);

/** Paneer: a white block with soft corners and a side that we can see. `spiced` for the marinated one. */
export const Paneer = ({
  at,
  size = 9,
  spiced = false,
  charred = false,
}: {
  at: Point[];
  size?: number;
  spiced?: boolean;
  charred?: boolean;
}) => {
  const [side, top, gleam] = spiced ? ['#a3400f', '#ee8428', '#ffd58a'] : ['#d3ae72', '#fff4da', '#ffffff'];
  return at.map(([x, y, degrees = 0]) => (
    <g key={`${x} ${y}`}>
      <path d={box(x + size * 0.12, y + size * 0.3, size * 1.04, size * 1.04, degrees)} fill="#2b1230" opacity=".28" />
      <path d={box(x + size * 0.04, y + size * 0.16, size, size, degrees)} fill={side} />
      <path d={box(x, y, size, size * 0.96, degrees)} fill={top} />
      {charred ? (
        // Two bars of the grill, and a corner that caught fire.
        <path
          d={spots('-.24 .02 .7, .16 -.04 .55, .4 .3 .1')
            .map(([across, down, long = 0]) => {
              const [dx, dy] = turned([across * size, down * size], degrees);
              return dash(x + dx, y + dy, size * long, degrees + 72);
            })
            .join('')}
          stroke="#5a1f0c"
          strokeWidth={size * 0.13}
          strokeLinecap="round"
        />
      ) : (
        <path
          d={dash(x - size * 0.12, y - size * 0.24, size * 0.4, degrees)}
          stroke={gleam}
          strokeWidth={size * 0.12}
          strokeLinecap="round"
        />
      )}
    </g>
  ));
};

/** Turned, and mirrored where needed so that the light stays on top. Food inside is drawn around 0 0. */
export const Put = ({
  x,
  y,
  turn = 0,
  s = 1,
  children,
}: {
  x: number;
  y: number;
  turn?: number;
  s?: number;
  children: ReactNode;
}) => <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s} ${Math.abs(turn) > 90 ? -s : s})`}>{children}</g>;

/** A chicken leg, 32 long: what says "chicken" from across the room. */
export const ChickenLeg = ({
  x,
  y,
  turn,
  s,
  shade,
  fill,
  light,
}: Tones & { x: number; y: number; turn?: number; s?: number }) => {
  const meat = 'M-8 -2.6C-3 -3.5 0 -9 7 -9C14 -9 16.5 -4 16 1C15.500 7 9 10 2 7.5C-2 6 -5 3 -8 2.6Z';
  return (
    <Put x={x} y={y} turn={turn} s={s}>
      <path d={meat} fill="#2b1230" opacity=".3" transform="translate(.6 2)" />
      <path d="M-15 0H-6" stroke="#c9a876" strokeWidth="4" strokeLinecap="round" />
      <path d={dot(-15.5, -1.8, 2.3) + dot(-15.5, 1.9, 2.3)} fill="#e4caa0" />
      <path d="M-15.5 -1H-6" stroke="#fff3d9" strokeWidth="2.2" strokeLinecap="round" />
      <path d={meat} fill={shade} />
      <path d="M-8 -2.6C-3 -3.5 0 -9 7 -9C13 -9 15.5 -5 15 -1C13 4 7 6 1 4.5C-3 3.5 -5 1 -8 .6Z" fill={fill} />
      <path d="M1 -4C4 -7 8 -7.5 11 -5.5" fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4 1.5l4 -1M9 3l3.500 -2" fill="none" stroke={shade} strokeWidth="1.3" strokeLinecap="round" />
    </Put>
  );
};

/** A piece of mutton on the bone. The bone sticks out at `turn`. */
export const Mutton = ({
  x,
  y,
  r = 9,
  seed = 1,
  turn,
  shade,
  fill,
  light,
}: Tones & { x: number; y: number; r?: number; seed?: number; turn?: number }) => {
  const meat = blob(x, y, r, r * 0.84, seed, 0.16, 8);
  const [dx, dy] = turned([r * 1.35, 0], turn ?? 0);
  const [ex, ey] = [x + dx, y + dy];
  return (
    <>
      {turn !== undefined && (
        <>
          <path d={`M${x} ${y}L${ex} ${ey}`} stroke="#b98d58" strokeWidth={r * 0.52} strokeLinecap="round" />
          <path
            d={`M${x} ${y - 0.7}L${ex} ${ey - 0.7}`}
            stroke="#fbe8c6"
            strokeWidth={r * 0.36}
            strokeLinecap="round"
          />
          <circle cx={ex} cy={ey} r={r * 0.3} fill="#fff6e2" stroke="#b98d58" strokeWidth=".7" />
          <circle cx={ex} cy={ey} r={r * 0.13} fill="#a8503a" />
        </>
      )}
      <Lump d={meat} x={x} y={y} shade={shade} fill={fill} light={light} />
      <path
        d={spots('-.35 .2 .7, .1 .42 .8, .38 -.02 .5')
          .map(([across, down, long = 0]) => dash(x + across * r, y + down * r, r * long, 14 + seed * 7, 0.18))
          .join('')}
        stroke={shade}
        strokeWidth={r * 0.1}
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
};

const HALF_EGG = 'M-1.15 0C-1.15 -.62 -.65 -1 0 -1C.75 -1 1.4 -.5 1.4 0C1.400 .5 .75 1 0 1C-.65 1 -1.15 .62 -1.15 0Z';
/** Half a boiled egg. The yolk is pale and dry, or it would pass for a fried one. */
export const Egg = ({ x, y, r = 10, turn = 0 }: { x: number; y: number; r?: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${r})`}>
    <path d={HALF_EGG} fill="#2b1230" opacity=".3" transform="translate(.1 .36)" />
    <path d={HALF_EGG} fill="#c98a3e" transform="translate(.02 .16)" />
    <path d={HALF_EGG} fill="#efe0c2" transform="translate(0 .05)" />
    <path d={HALF_EGG} fill="#fffdf6" transform="translate(-.02 -.06) scale(.95 .92)" />
    <circle cx="-.12" cy="-.04" r=".55" fill="#e0a02c" />
    <circle cx="-.13" cy="-.06" r=".5" fill="#fbd05c" />
    <path
      d="M-.35 -.2h.01M-.02 -.32h.01M.12 -.02h.01M-.2 .18h.01M-.38 .06h.01"
      stroke="#e3a637"
      strokeWidth=".09"
      strokeLinecap="round"
    />
    <path d="M.62 -.3l.2 .12M.7 .3l.16 -.06M-.86 .3l.12 .14" stroke="#d9731f" strokeWidth=".09" strokeLinecap="round" />
  </g>
);

/** A flat bread with the brown spots of the tawa. */
export const Bread = ({
  x,
  y,
  r,
  seed = 1,
  shade = '#b87a30',
  fill = '#edbd6c',
  light = '#fbdc9c',
  spot = '#a9601f',
}: Partial<Tones> & { x: number; y: number; r: number; seed?: number; spot?: string }) => (
  <>
    <path d={blob(x, y, r, r, seed, 0.03, 14)} fill="#2b1230" opacity=".25" transform="translate(1 2)" />
    <path d={blob(x, y, r, r, seed, 0.03, 14)} fill={shade} />
    <path d={blob(x - 0.4, y - 0.8, r * 0.97, r * 0.96, seed, 0.03, 14)} fill={fill} />
    <path d={blob(x - r * 0.1, y - r * 0.12, r * 0.76, r * 0.74, seed + 3, 0.08)} fill={light} opacity=".7" />
    <path
      d={each(scatter(17, x, y, r * 0.84, r * 0.84, seed), ([sx, sy], i) =>
        blob(sx, sy, r * (0.05 + (i % 4) * 0.025), r * (0.04 + (i % 3) * 0.025), seed + i, 0.25, 7),
      )}
      fill={spot}
      opacity=".8"
    />
  </>
);
