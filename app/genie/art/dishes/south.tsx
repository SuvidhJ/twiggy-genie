import { arc, blob, dashes, dot, each, scatter } from '../draw.ts';
import { Beads, Gravy, Lump, PEAS, Rice, Dice } from '../food.tsx';
import { Cashews, Chilli, Coriander, Leaves, Lemon, Peanuts, Specks } from '../garnish.tsx';
import { BananaLeaf, Katori, LeafLining, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';

const Sambar = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <Katori x={x} y={y} r={r}>
    <Gravy x={x} y={y} r={r * 0.84} edge="#9c3f0c" fill="#d9761c" light="#f6a540" oil="#ffc766" seed={3} />
    <Dice
      at={[
        [x + r * 0.35, y + r * 0.2],
        [x - r * 0.1, y - r * 0.35],
      ]}
      size={r * 0.3}
      shade="#a83a12"
      fill="#f28a3c"
    />
    <Coriander
      at={[
        [x - r * 0.3, y + r * 0.25],
        [x + r * 0.25, y - r * 0.3],
      ]}
      size={r * 0.2}
    />
  </Katori>
);

const Chutney = ({ x, y, r, red = false }: { x: number; y: number; r: number; red?: boolean }) => (
  <Katori x={x} y={y} r={r}>
    {red ? (
      <Gravy x={x} y={y} r={r * 0.84} edge="#8f1f0f" fill="#d5402a" light="#f47a55" />
    ) : (
      <Gravy x={x} y={y} r={r * 0.84} edge="#d9cfae" fill="#fbf7e6" light="#ffffff" />
    )}
    <Specks at={scatter(6, x, y, r * 0.5, r * 0.5, 4)} r={r * 0.05} fill={red ? '#ffc09a' : '#3a2412'} />
    <Leaves at={[[x - r * 0.3, y + r * 0.2, -30]]} length={r * 0.7} />
  </Katori>
);

const Idli = ({ x, y, r = 17 }: { x: number; y: number; r?: number }) => (
  <>
    <ellipse cx={x + 1.5} cy={y + 3.5} rx={r} ry={r * 0.94} fill="#2b1230" opacity=".3" />
    <ellipse cx={x} cy={y + 1.5} rx={r} ry={r * 0.94} fill="#c9bfa4" />
    <ellipse cx={x} cy={y} rx={r} ry={r * 0.92} fill="#f3ecd8" />
    <ellipse cx={x - 1} cy={y - 1.2} rx={r * 0.82} ry={r * 0.74} fill="#fffdf4" />
    <path d={each(scatter(9, x, y, r * 0.66, r * 0.6, x), ([px, py]) => dot(px, py, 0.6))} fill="#ddd2b6" />
  </>
);

const VADA = { shade: '#8f4a14', fill: '#d98a30', light: '#ffd07a' };
const Vada = ({ x, y, r = 16, seed }: { x: number; y: number; r?: number; seed: number }) => (
  <>
    <Lump d={blob(x, y, r, r * 0.95, seed, 0.06, 13)} x={x} y={y} {...VADA} lift={2} />
    <path
      d={dashes(scatter(16, x, y, r * 0.86, r * 0.8, seed), 2.2, seed, 0.4)}
      fill="none"
      stroke="#a65a1a"
      strokeWidth="1"
      strokeLinecap="round"
    />
    <path d={blob(x, y + 0.3, r * 0.31, r * 0.29, seed + 2, 0.1, 8)} fill="#6b330c" />
    <path d={blob(x + 0.7, y + 1.2, r * 0.24, r * 0.2, seed + 2, 0.1, 8)} fill="#33170a" />
    <path d={arc(x, y, r * 0.74, 200, 262)} fill="none" stroke="#ffe3a6" strokeWidth="2" strokeLinecap="round" />
  </>
);

/** The rings that the back of the ladle leaves on a dosa. */
const griddle = (x: number, y: number, radii: number[], from: number, to: number) =>
  radii.map(r => arc(x, y, r, from, to)).join('');

export const SOUTH: Dishes = {
  'masala dosa': {
    tint: 'sand',
    art: () => (
      <>
        <Steel />
        <Sambar x={30} y={28} r={14.5} />
        <Chutney x={57} y={20} r={11} />
        <Chutney x={78} y={35} r={10} red />
        {/* One long roll, longer than its plate. */}
        <g transform="translate(50 63) rotate(-13)">
          <path
            d="M-49 -11C-20 -14 20 -14 47 -11C51 -6 51 7 47 12C20 15 -20 15 -49 12C-53 6 -53 -6 -49 -11Z"
            fill="#2b1230"
            opacity=".3"
            transform="translate(1 3)"
          />
          <path
            d="M-49 -11C-20 -14 20 -14 47 -11C51 -6 51 7 47 12C20 15 -20 15 -49 12C-53 6 -53 -6 -49 -11Z"
            fill="#a85a16"
          />
          <path
            d="M-49 -11C-20 -14 20 -14 47 -11C50 -7 50 2 47 6C20 9 -20 9 -49 6C-52 2 -52 -7 -49 -11Z"
            fill="#e59a35"
          />
          <path
            d="M-44 -9C-18 -12 18 -12 42 -9C44 -6 43 -4 41 -3C18 -6 -18 -6 -43 -3C-46 -5 -46 -7 -44 -9Z"
            fill="#ffcd74"
          />
          <path
            d={[-34, -24, -14, -4, 6, 16, 26, 36].map(x => `M${x} -12Q${x + 5} 0 ${x - 1} 13`).join('')}
            fill="none"
            stroke="#b9691c"
            strokeWidth="1.300"
            opacity=".7"
          />
          <path
            d={each(scatter(30, -2, 1, 42, 9, 6), ([x, y], i) =>
              blob(x, y, i % 3 ? 1.1 : 2.2, i % 3 ? 0.8 : 1.3, i + 1, 0.3, 6),
            )}
            fill="#9a4c12"
            opacity=".55"
          />
          <path d="M-48 -10C-54 -5 -54 7 -48 11C-43 7 -43 -6 -48 -10Z" fill="#7a3a0e" />
          <path d={blob(-48.5, 0.5, 4.6, 7.5, 4, 0.2, 9)} fill="#f3c22f" />
          <path d={blob(-49.5, -1.5, 2.6, 4, 7, 0.2, 9)} fill="#ffe272" />
          <Specks
            at={[
              [-48, 3],
              [-50, -3],
              [-46.5, -1],
            ]}
            r={0.7}
            fill="#3b6b22"
          />
        </g>
      </>
    ),
  },
  'mysore masala dosa': {
    tint: 'leaf',
    art: () => (
      <>
        <BananaLeaf />
        <Chutney x={75} y={77} r={12} />
        {/* Folded into a quarter, and open enough to show the red chutney inside. */}
        <path d="M9 88L22 13C48 6 83 26 90 57Z" fill="#2b1230" opacity=".32" transform="translate(1.500 3)" />
        <path d="M9 88L20 15C48 6 86 28 91 59C89 64 84 65 80 63Z" fill="#a85a16" />
        <path d="M10 86L21 16C48 8 83 28 89 58C87 61 84 62 80 60Z" fill="#e59a35" />
        <path d="M11 86L24 22C46 17 76 32 82 59C80 62 77 63 74 62Z" fill="#b3200f" />
        <path d="M13 84L27 27C46 23 70 35 76 58Z" fill="#dc3f22" />
        <path d={blob(58, 43, 13, 9, 3, 0.25, 11)} fill="#d8980f" />
        <path d={blob(57, 41.5, 11.5, 7.5, 3, 0.25, 11)} fill="#f8cf3e" />
        <Beads
          at={[
            [53, 39],
            [62, 45],
            [66, 41],
          ]}
          r={1.7}
          {...PEAS}
        />
        <path d="M11 87L25 30C42 28 60 40 66 62Z" fill="#2b1230" opacity=".3" transform="translate(1.500 -1)" />
        <path d="M9 88L22 32C40 29 60 42 66 65Z" fill="#b8651a" />
        <path d="M10 86.500L23 33.500C40 31 58 43 64 63.500Z" fill="#eda63d" />
        <path d="M14 78L25 38C35 37 45 42 50 48C36 46 25 58 14 78Z" fill="#ffd07a" />
        <path
          d={griddle(10, 87, [16, 26, 36, 46], -74, -26)}
          fill="none"
          stroke="#b9691c"
          strokeWidth="1.300"
          opacity=".7"
        />
        <path
          d={each(scatter(16, 32, 60, 16, 13, 8), ([x, y], i) =>
            blob(x, y, i % 3 ? 1.1 : 2, i % 3 ? 0.9 : 1.4, i + 1, 0.3, 6),
          )}
          fill="#9a4c12"
          opacity=".5"
        />
      </>
    ),
  },
  'idli sambar': {
    tint: 'leaf',
    art: () => (
      <>
        <Steel />
        <LeafLining />
        <Sambar x={33} y={31} r={19} />
        <Chutney x={71} y={26} r={12} red />
        <Idli x={31} y={67} />
        <Idli x={72} y={57} />
        <Idli x={54} y={75} r={18} />
        <Coriander
          at={[
            [52, 72],
            [57, 75],
            [54, 78],
          ]}
          size={2.2}
        />
      </>
    ),
  },
  'medu vada': {
    tint: 'sand',
    art: () => (
      <>
        <Steel />
        <LeafLining />
        <Chutney x={70} y={27} r={15} />
        <Vada x={33} y={34} r={18} seed={2} />
        <Vada x={66} y={63} r={18} seed={5} />
        <Vada x={33} y={70} r={18} seed={9} />
      </>
    ),
  },
  'rava upma': {
    tint: 'turmeric',
    art: () => (
      <>
        <Steel />
        <LeafLining />
        <Chutney x={76} y={29} r={12} />
        {/* A mound turned out of a bowl. */}
        <circle cx="46" cy="57" r="29" fill="#2b1230" opacity=".3" />
        <path d={blob(44.5, 53.5, 28, 27, 6, 0.04, 16)} fill="#c39a55" />
        <path d={blob(43.5, 51.5, 26, 25, 6, 0.04, 16)} fill="#f2dda6" />
        <path d={blob(40, 46, 17, 15, 3, 0.08, 12)} fill="#fff3cf" />
        <path d={each(scatter(120, 44, 53, 26, 25, 4), ([x, y]) => dot(x, y, 0.75))} fill="#d3ae68" />
        <path d={each(scatter(70, 42, 50, 22, 21, 8), ([x, y]) => dot(x, y, 0.7))} fill="#fffaf0" />
        <Dice at={scatter(9, 44, 55, 21, 19, 3)} size={3.2} shade="#b9500f" fill="#f5893a" />
        <Beads at={scatter(8, 45, 53, 21, 20, 6)} r={2.1} {...PEAS} />
        <Specks at={scatter(16, 44, 52, 22, 20, 9)} r={0.8} fill="#3a2016" />
        <Cashews
          at={[
            [38, 40, 10],
            [56, 50, 120],
            [34, 62, 250],
            [50, 66, 40],
          ]}
          size={3.2}
        />
        <Leaves
          at={[
            [40, 50, -28],
            [46, 53, 40],
          ]}
          length={11}
        />
        <Chilli x={51} y={39} length={12} turn={24} red />
      </>
    ),
  },
  'lemon rice': {
    tint: 'leaf',
    art: () => (
      <>
        <BananaLeaf />
        <path d={blob(47, 53, 34, 28, 4, 0.05, 16)} fill="#2b1230" opacity=".3" transform="translate(1.500 3)" />
        <Rice
          x={47}
          y={51}
          rx={34}
          ry={27.5}
          base="#f7c71e"
          shade="#c98d08"
          length={5}
          grains={[
            [120, '#ffd83a'],
            [70, '#ffee8a'],
          ]}
          seed={4}
        />
        <Peanuts at={scatter(11, 46, 50, 27, 21, 7)} size={2.7} seed={3} />
        <Specks at={scatter(18, 47, 51, 29, 22, 2)} r={0.8} fill="#3a2016" />
        <Leaves
          at={[
            [30, 45, -40],
            [36, 60, 20],
            [56, 36, 15],
            [60, 62, -50],
          ]}
          length={12}
        />
        <Chilli x={44} y={43} length={17} turn={-24} red />
        <Chilli x={62} y={51} length={15} turn={38} red />
        <Lemon x={82} y={28} r={10} half turn={24} />
        <Lemon x={82} y={74} r={9} />
      </>
    ),
  },
};
