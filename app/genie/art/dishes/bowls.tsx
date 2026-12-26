import { arc, blob, dash, dashes, dot, each, scatter } from '../draw.ts';
import { Beads, Dice, PEAS, Paneer, Put, Rice } from '../food.tsx';
import { Chilli, Coriander, Leaves, Lemon, Mint, OnionRings, Specks } from '../garnish.tsx';
import { Bowl, China, Pattal } from '../ware.tsx';
import { CAPSICUM, Petals } from './curries.tsx';
import type { Dishes } from './dish.ts';

/** Half a cherry tomato, cut side up. */
const Tomato = ({ x, y, r = 6 }: { x: number; y: number; r?: number }) => (
  <>
    <circle cx={x + 0.6} cy={y + 1.3} r={r} fill="#2b1230" opacity=".28" />
    <circle cx={x} cy={y} r={r} fill="#b3200f" />
    <circle cx={x} cy={y} r={r * 0.82} fill="#f2533a" />
    <path
      d={each(
        [
          [0, -0.4],
          [0.38, 0.2],
          [-0.38, 0.2],
        ],
        ([dx, dy]) => dot(x + dx * r, y + dy * r, r * 0.24, r * 0.2),
      )}
      fill="#ffb648"
    />
  </>
);

/** A slice of cucumber. */
const Cucumber = ({ x, y, r = 7 }: { x: number; y: number; r?: number }) => (
  <>
    <circle cx={x + 0.6} cy={y + 1.3} r={r} fill="#2b1230" opacity=".28" />
    <circle cx={x} cy={y} r={r} fill="#2f7a2e" />
    <circle cx={x} cy={y} r={r * 0.86} fill="#d9f0a6" />
    <circle cx={x} cy={y} r={r * 0.52} fill="#eefacb" />
    <path
      d={each(
        [0, 60, 120, 180, 240, 300].map(a => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]),
        ([dx, dy]) => dot(x + dx * r * 0.36, y + dy * r * 0.36, 0.7),
      )}
      fill="#a5c96a"
    />
  </>
);

/** Frilled lettuce, a few leaves of it. */
const Lettuce = ({ at, r = 15 }: { at: [x: number, y: number, seed: number][]; r?: number }) =>
  at.map(([x, y, seed]) => (
    <g key={seed}>
      <path d={blob(x, y + 1, r, r * 0.9, seed, 0.26, 17)} fill="#2c6b26" />
      <path d={blob(x, y, r * 0.95, r * 0.84, seed, 0.26, 17)} fill="#62b23c" />
      <path d={blob(x - r * 0.1, y - r * 0.1, r * 0.6, r * 0.5, seed + 1, 0.26, 13)} fill="#a5d95e" />
      <path
        d={dash(x, y, r * 1.3, seed * 40, 0.1)}
        stroke="#dff2a8"
        strokeWidth="1.300"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  ));

export const BOWLS: Dishes = {
  'grilled chicken bowl': {
    tint: 'sky',
    art: () => (
      <>
        <Bowl rim="#e9e0d2" wall="#a5937c" light="#ffffff" />
        <Rice
          x={50}
          y={50}
          rx={40}
          base="#e6cfa0"
          shade="#b3945c"
          grains={[
            [90, '#f6e6c2'],
            [50, '#fff7e2'],
          ]}
          seed={3}
        />
        <Lettuce
          at={[
            [27, 31, 2],
            [44, 21, 5],
            [22, 48, 8],
          ]}
          r={14}
        />
        <Beads at={scatter(24, 70, 27, 13, 11, 4)} r={2.5} shade="#b8860b" fill="#ffd23c" light="#fff6b8" />
        <Tomato x={80} y={47} />
        <Tomato x={76} y={60} />
        <Cucumber x={36} y={80} />
        <Cucumber x={48} y={83} />
        <Cucumber x={24} y={70} />
        {/* A breast in slices, with the stripes of the grill. */}
        {[-22, -11, 0, 11, 22].map((dx, i) => (
          <g key={dx} transform={`translate(${51 + dx * 0.9} ${53 - dx * 0.25}) rotate(-14)`}>
            <path
              d="M-5 -15C-1 -18 5 -17 6 -12L6.500 13C5 18 -2 18 -5 14Z"
              fill="#2b1230"
              opacity=".3"
              transform="translate(1.200 2)"
            />
            <path d="M-5 -15C-1 -18 5 -17 6 -12L6.500 13C5 18 -2 18 -5 14Z" fill="#fbe3bd" />
            <path d="M-6 -15C-2 -18 3 -17 4 -12L4.500 13C3 17 -3 18 -6 14Z" fill={i % 2 ? '#d98632' : '#e08f3a'} />
            <path
              d="M-5.500 -9L3.800 -12M-5.700 -1L4 -4M-5.700 7L4.200 4"
              stroke="#5a2410"
              strokeWidth="2.400"
              strokeLinecap="round"
            />
            <path d="M-4 -14Q-1 -16 2 -14.500" stroke="#ffd9a0" strokeWidth="1.300" strokeLinecap="round" fill="none" />
          </g>
        ))}
        <Coriander
          at={[
            [64, 74],
            [69, 72],
            [66, 78],
          ]}
          size={3.4}
        />
        <Lemon x={63} y={82} r={7} half turn={-30} />
      </>
    ),
  },
  'quinoa salad': {
    tint: 'leaf',
    art: () => (
      <>
        <Bowl rim="#4f8f86" wall="#24564f" light="#c4ebe2" />
        <circle cx="50" cy="50" r="41" fill="#a8864a" />
        <path d={each(scatter(170, 50, 50, 39.5, 39.5, 3), ([x, y]) => dot(x + 0.3, y + 0.7, 1.5))} fill="#8a6a30" />
        <path d={each(scatter(170, 50, 50, 39.5, 39.5, 3), ([x, y]) => dot(x, y, 1.35))} fill="#f4e0aa" />
        <path d={each(scatter(60, 50, 50, 39, 39, 8), ([x, y]) => dot(x, y, 1.3))} fill="#b3492c" />
        <Cucumber x={31} y={31} r={8.5} />
        <Cucumber x={43} y={26} r={8.5} />
        <Cucumber x={66} y={69} r={8.5} />
        <Avocado x={66} y={33} />
        <Tomato x={29} y={58} r={7} />
        <Tomato x={41} y={70} r={7} />
        <Tomato x={75} y={54} r={6.5} />
        <Tomato x={50} y={46} r={6.5} />
        {/* Almonds: the menu lists tree nuts. */}
        <Leaves
          at={[
            [52, 60, 20],
            [34, 43, -40],
            [54, 78, -20],
            [20, 44, 80],
            [60, 50, 60],
          ]}
          length={8}
          fat={0.42}
          fill="#c5803a"
          dark="#7a4416"
          rib="#eab878"
        />
        <Mint
          at={[
            [47, 57, 150],
            [48, 58, 220],
            [61, 82, 0],
            [22, 70, -30],
          ]}
          length={10}
        />
      </>
    ),
  },
  'paneer tikka salad': {
    tint: 'chilli',
    art: () => (
      <>
        <China band="#6b8f2a" />
        <Lettuce
          at={[
            [29, 32, 2],
            [52, 23, 5],
            [74, 34, 7],
            [79, 58, 9],
            [62, 77, 3],
            [36, 77, 6],
            [21, 56, 4],
            [50, 50, 8],
          ]}
          r={17}
        />
        <Tomato x={25} y={42} r={6.5} />
        <Tomato x={75} y={70} r={6.5} />
        <Cucumber x={71} y={25} r={7.5} />
        <Cucumber x={28} y={74} r={7.5} />
        <OnionRings
          at={[
            [50, 14],
            [51, 86],
          ]}
          r={5.5}
        />
        <Skewer x={48} y={39} turn={-24} />
        <Skewer x={53} y={62} turn={-24} />
      </>
    ),
  },
  'sprouts chaat': {
    tint: 'sand',
    art: () => (
      <>
        <Pattal />
        <path d={blob(50, 49, 33, 32, 5, 0.06, 15)} fill="#4c5a18" />
        {/* Every bean has its little white tail. */}
        <g fill="none" strokeLinecap="round">
          <path
            d={dashes(scatter(48, 50, 50, 30, 30, 4), 8, 6, 0.9)}
            stroke="#a8a05c"
            strokeWidth="2.200"
            transform="translate(.4 .8)"
          />
          <path d={dashes(scatter(48, 50, 50, 30, 30, 4), 8, 6, 0.9)} stroke="#fdf8df" strokeWidth="1.700" />
        </g>
        <Beads at={scatter(54, 50, 49, 30.5, 30, 4)} r={2.9} shade="#4a6a18" fill="#93b83a" light="#e6f5a4" />
        <Dice at={scatter(9, 50, 50, 27, 27, 7)} size={4.6} shade="#8f1a10" fill="#ee4a30" seed={3} />
        <Dice at={scatter(8, 50, 49, 26, 26, 2)} size={3.8} shade="#8a3a6c" fill="#eeb4d2" seed={8} />
        <Coriander
          at={[
            [36, 36],
            [62, 40],
            [48, 62],
            [68, 60],
            [32, 58],
          ]}
          size={3.3}
        />
        <Lemon x={69} y={28} r={9.5} half turn={18} />
      </>
    ),
  },
  'millet khichdi': {
    tint: 'turmeric',
    art: () => (
      <>
        <Bowl rim="#e0b04a" wall="#8a5f14" light="#fff0b8" />
        <circle cx="50" cy="50" r="41" fill="#c98f1c" />
        <path d={blob(49, 48.5, 38.5, 37.5, 6, 0.04, 14)} fill="#efc044" />
        <path d={blob(44, 42, 25, 22, 3, 0.1, 12)} fill="#fbd768" />
        <path d={each(scatter(130, 50, 50, 38, 38, 5), ([x, y]) => dot(x, y, 1))} fill="#cf9620" />
        <path d={each(scatter(90, 49, 49, 37, 37, 9), ([x, y]) => dot(x, y, 0.95))} fill="#fff0b0" />
        <Dice at={scatter(10, 50, 50, 33, 33, 3)} size={4.4} shade="#b9500f" fill="#f98a34" seed={2} />
        <Beads at={scatter(11, 50, 50, 34, 34, 8)} r={2.6} {...PEAS} />
        {/* The tadka, poured on last: hot oil, cumin, a chilli and curry leaves. */}
        <path d={blob(51, 49, 19, 15, 4, 0.16, 11)} fill="#a84a0c" opacity=".55" />
        <path d={blob(50, 48, 16.5, 12.5, 4, 0.16, 11)} fill="#f08a1c" opacity=".8" />
        <path d={arc(50, 48, 13, 195, 265, 9)} fill="none" stroke="#ffe0a0" strokeWidth="1.600" strokeLinecap="round" />
        <Specks at={scatter(18, 50, 49, 16, 12, 5)} r={0.9} fill="#3a1a0c" />
        <Leaves
          at={[
            [38, 54, -24],
            [54, 44, 30],
          ]}
          length={13}
        />
        <Chilli x={54} y={53} length={20} turn={-16} red />
      </>
    ),
  },
};

function Avocado({ x, y }: { x: number; y: number }) {
  return (
    <>
      {[0, 1, 2, 3].map(i => (
        <g key={i} fill="none" strokeLinecap="round">
          <path
            d={arc(x - 6 + i * 4.6, y + i * 3, 11, 180, 290)}
            stroke="#2f5f22"
            strokeWidth="5.200"
            transform="translate(.4 1)"
          />
          <path d={arc(x - 6 + i * 4.6, y + i * 3, 11, 180, 290)} stroke="#9ccb4c" strokeWidth="4.400" />
          <path d={arc(x - 6 + i * 4.6, y + i * 3, 9.8, 185, 285)} stroke="#eef2a4" strokeWidth="1.800" />
        </g>
      ))}
    </>
  );
}

function Skewer({ x, y, turn }: { x: number; y: number; turn: number }) {
  return (
    <Put x={x} y={y} turn={turn}>
      <path
        d="M-45 1H45"
        stroke="#2b1230"
        strokeWidth="2.400"
        strokeLinecap="round"
        opacity=".3"
        transform="translate(1 2)"
      />
      <path d="M-45 0H45" stroke="#c99a5a" strokeWidth="2.200" strokeLinecap="round" />
      <Petals
        at={[
          [-15, 0, 90],
          [15, 0, 90],
        ]}
        size={13}
        {...CAPSICUM}
      />
      <Paneer
        at={[
          [-26, 0, 4],
          [0, 0, -4],
          [27, 0, 3],
        ]}
        size={16}
        spiced
        charred
      />
    </Put>
  );
}
