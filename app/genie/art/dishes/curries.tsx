import { blob, box, dash, dot, each, scatter } from '../draw.ts';
import { Bread, ChickenLeg, Gravy, Lump, Mutton, Paneer, type Tones } from '../food.tsx';
import { Butter, Chilli, Coriander, Cream, Leaves, OnionRings, Specks, Strands } from '../garnish.tsx';
import { Bowl, China, Copper, Handles, Kadai, Katori, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';
import { MUTTON } from './rice.tsx';

/** Tandoori chicken without the bone, scorched at the edges. */
const Tikka = ({ x, y, r = 9, seed }: { x: number; y: number; r?: number; seed: number }) => (
  <>
    <Lump d={blob(x, y, r, r * 0.78, seed, 0.2, 8)} x={x} y={y} shade="#96330f" fill="#e8772a" light="#ffc283" />
    <path
      d={each(scatter(4, x, y, r * 0.75, r * 0.55, seed), ([px, py]) => dash(px, py, r * 0.42, 60 + seed * 9))}
      stroke="#4d1a0a"
      strokeWidth={r * 0.16}
      strokeLinecap="round"
      opacity=".85"
    />
  </>
);

/** Squares of capsicum or petals of onion. */
export const Petals = ({
  at,
  size = 8,
  shade,
  fill,
  light,
}: Tones & { at: [x: number, y: number, degrees: number][]; size?: number }) => (
  <>
    <path
      d={at.map(([x, y, degrees]) => box(x + 0.4, y + 1.3, size, size * 0.8, degrees, 0.3)).join('')}
      fill={shade}
    />
    <path d={at.map(([x, y, degrees]) => box(x, y, size, size * 0.8, degrees, 0.3)).join('')} fill={fill} />
    <path
      d={at.map(([x, y, degrees]) => dash(x - size * 0.05, y - size * 0.16, size * 0.5, degrees)).join('')}
      stroke={light}
      strokeWidth={size * 0.13}
      strokeLinecap="round"
    />
  </>
);
export const CAPSICUM: Tones = { shade: '#205c1e', fill: '#4aa636', light: '#a9e07a' };
export const ONION: Tones = { shade: '#a0427a', fill: '#f1bfd6', light: '#ffffff' };

export const CURRIES: Dishes = {
  'dal makhani': {
    tint: 'sand',
    art: () => (
      <>
        <Copper />
        <Gravy r={36} edge="#2c1009" fill="#5f2814" light="#8a4326" oil="#c9702e" seed={4} />
        <path
          d={each(scatter(34, 50, 50, 32, 32, 5), ([x, y], i) => dash(x, y, 2.6, i * 47))}
          stroke="#34130a"
          strokeWidth="2.400"
          strokeLinecap="round"
        />
        <path
          d={each(scatter(34, 49.6, 49.3, 32, 32, 5), ([x, y], i) => dash(x, y, 1.4, i * 47))}
          stroke="#a05a34"
          strokeWidth=".8"
          strokeLinecap="round"
        />
        <Cream x={50} y={51} r={22} turn={20} />
        <Butter x={51} y={50} s={1} />
        <Coriander
          at={[
            [72, 66],
            [76, 62],
            [28, 34],
          ]}
          size={3}
        />
      </>
    ),
  },
  'paneer butter masala': {
    tint: 'turmeric',
    art: () => (
      <>
        <China glaze="#fffdf8" />
        <Gravy r={36.5} edge="#c5480f" fill="#f0812a" light="#ffb163" oil="#ffc07a" seed={2} />
        <Paneer
          at={[
            [36, 37, 14],
            [56, 32, -18],
            [69, 48, 8],
            [47, 52, 32],
            [31, 58, -10],
            [59, 67, 18],
          ]}
          size={13}
        />
        <path
          d="M24 46C36 60 42 74 52 78M41 45C54 40 60 46 60 57M66 60C74 62 76 58 79 52"
          fill="none"
          stroke="#fff3dc"
          strokeWidth="2.200"
          strokeLinecap="round"
        />
        <Strands at={scatter(16, 50, 50, 28, 28, 3)} stroke="#4c6b1c" length={2.6} width={1} />
        <Coriander
          at={[
            [45, 65],
            [48, 67],
            [66, 35],
          ]}
          size={2.8}
        />
      </>
    ),
  },
  'kadai paneer': {
    tint: 'chilli',
    art: () => (
      <>
        <Kadai />
        <Gravy r={36} edge="#6e1a08" fill="#b83a14" light="#dc6530" oil="#f29a4c" seed={6} />
        <Petals
          at={[
            [31, 45, 20],
            [52, 27, -30],
            [73, 53, 50],
            [44, 71, 10],
            [58, 49, 80],
          ]}
          size={11}
          {...CAPSICUM}
        />
        <Petals
          at={[
            [41, 31, 60],
            [66, 36, 10],
            [33, 63, -40],
            [60, 70, 30],
          ]}
          size={9.5}
          {...ONION}
        />
        <Paneer
          at={[
            [42, 43, 10],
            [63, 60, -20],
            [45, 58, 40],
            [55, 38, 28],
            [28, 54, 5],
          ]}
          size={12}
        />
        <Specks at={scatter(22, 50, 50, 31, 31, 3)} r={0.9} fill="#e3b05a" />
        <Coriander
          at={[
            [50, 50],
            [36, 52],
            [68, 47],
            [52, 64],
          ]}
          size={2.8}
        />
        <Chilli x={65} y={74} length={15} turn={-28} red />
      </>
    ),
  },
  'butter chicken': {
    tint: 'chilli',
    art: () => (
      <>
        <Handles fill="#9aa3b2" light="#ffffff" />
        <Bowl rim="#f1f4f7" wall="#8b94a5" light="#ffffff" r={41} />
        <Gravy r={36.3} edge="#b8390c" fill="#ea6a1e" light="#ff9f55" oil="#ffc07a" seed={8} />
        <Tikka x={36} y={36} r={11} seed={2} />
        <Tikka x={61} y={35} r={10.5} seed={5} />
        <Tikka x={34} y={60} r={10} seed={7} />
        <ChickenLeg x={62} y={59} turn={152} s={1.15} shade="#96330f" fill="#e8772a" light="#ffc283" />
        <path
          d="M22 48C34 42 42 52 50 48C58 44 66 50 78 44M44 78C52 70 58 78 68 73"
          fill="none"
          stroke="#fff3dc"
          strokeWidth="2.600"
          strokeLinecap="round"
        />
        <Strands at={scatter(12, 50, 50, 28, 28, 4)} stroke="#4c6b1c" length={2.6} width={1} />
        <Coriander
          at={[
            [47, 63],
            [50, 65],
            [48, 28],
          ]}
          size={2.8}
        />
      </>
    ),
  },
  'rogan josh': {
    tint: 'brinjal',
    art: () => (
      <>
        <Copper handles={false} />
        <Gravy r={40} edge="#4d0a08" fill="#9c1f12" light="#cf4526" oil="#f0702a" seed={3} />
        <Mutton x={36} y={37} r={14} seed={3} {...MUTTON} />
        <Mutton x={65} y={41} r={13} seed={9} {...MUTTON} />
        <Mutton x={48} y={66} r={14.5} seed={5} {...MUTTON} />
        <Strands at={scatter(14, 50, 50, 27, 27, 6)} stroke="#ffd98a" length={6} width={1.1} seed={3} />
        <Coriander
          at={[
            [50, 48],
            [53, 50],
            [74, 60],
            [29, 56],
          ]}
          size={3}
        />
        <Leaves at={[[62, 72, -20]]} length={17} fat={0.2} fill="#8a8a42" dark="#55551f" rib="#cfcf90" />
      </>
    ),
  },
  'chettinad chicken': {
    tint: 'leaf',
    art: () => (
      <>
        <Bowl rim="#c9683a" wall="#6f2c12" light="#f2ab7c" />
        <Gravy r={41} edge="#1f0d06" fill="#5a2a10" light="#87471f" oil="#c5752a" seed={5} />
        <ChickenLeg x={37} y={37} turn={-30} s={1.25} shade="#3d1808" fill="#8a4318" light="#d98f4c" />
        <ChickenLeg x={62} y={60} turn={160} s={1.25} shade="#3d1808" fill="#8a4318" light="#d98f4c" />
        <Lump d={blob(68, 35, 9, 7, 4, 0.2, 8)} x={68} y={35} shade="#3d1808" fill="#8a4318" light="#d98f4c" />
        <Lump d={blob(34, 65, 9, 7, 6, 0.2, 8)} x={34} y={65} shade="#3d1808" fill="#8a4318" light="#d98f4c" />
        <Specks at={scatter(30, 50, 50, 35, 35, 7)} r={1} fill="#160a05" />
        <path
          d={each(scatter(18, 50, 50, 33, 33, 2), ([x, y], i) => dash(x, y, 3, i * 31))}
          stroke="#f0dcb4"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <Leaves
          at={[
            [46, 48, -20],
            [52, 50, 30],
            [20, 50, 60],
            [74, 47, 70],
            [44, 78, -14],
          ]}
          length={13}
        />
        <Chilli x={52} y={23} length={18} turn={12} red />
      </>
    ),
  },
  'chole bhature': {
    tint: 'turmeric',
    art: () => (
      <>
        <Steel />
        {/* Two bhature, blown up like balloons and wider than the plate. */}
        <Puffed x={63} y={33} r={29} seed={4} />
        <Puffed x={33} y={43} r={27} seed={8} />
        <Katori x={62} y={71} r={22}>
          <Gravy x={62} y={71} r={18.7} edge="#3a1408" fill="#7c3512" light="#a85a26" seed={3} />
          <path d={each(scatter(17, 62, 71, 15, 15, 5), ([x, y]) => dot(x + 0.3, y + 0.7, 3))} fill="#5c2508" />
          <path d={each(scatter(17, 62, 71, 15, 15, 5), ([x, y]) => dot(x, y, 2.7))} fill="#d9963f" />
          <path d={each(scatter(17, 62, 71, 15, 15, 5), ([x, y]) => dot(x - 0.7, y - 0.8, 1))} fill="#ffdc9a" />
          <Coriander
            at={[
              [60, 68],
              [66, 74],
              [57, 76],
            ]}
            size={2.2}
          />
        </Katori>
        <OnionRings
          at={[
            [27, 77],
            [35, 82],
          ]}
          r={6}
        />
        <Chilli x={20} y={70} length={15} turn={-50} />
      </>
    ),
  },
  'aloo paratha': {
    tint: 'sand',
    art: () => (
      <>
        <Steel />
        <Bread x={42} y={45} r={33} seed={3} />
        <Bread x={43.5} y={46} r={32} seed={6} fill="#e6b05a" />
        {/* A torn piece lifted off, so that the potato shows. */}
        <path d="M44 47L78 40C80 56 72 70 60 76Z" fill="#a9601f" />
        <path d="M46 49L76 43C77 56 70 67 60 73Z" fill="#f4cf62" />
        <path d={each(scatter(12, 63, 56, 9, 10, 4), ([x, y], i) => blob(x, y, 2.6, 2, i, 0.3, 7))} fill="#ffe89c" />
        <Specks
          at={[
            [60, 52],
            [66, 50],
            [70, 56],
            [62, 60],
            [64, 66],
            [56, 54],
          ]}
          r={0.9}
          fill="#4c8a2c"
        />
        <Specks
          at={[
            [64, 56],
            [70, 49],
            [60, 67],
          ]}
          r={0.7}
          fill="#c5341a"
        />
        <Butter x={34} y={38} s={1.15} />
        <Katori x={79} y={75} r={14}>
          <Gravy x={79} y={75} r={11.8} edge="#d5d3c6" fill="#fdfcf6" light="#e9e7da" />
          <Specks
            at={[
              [77, 74],
              [82, 77],
              [80, 71],
            ]}
            r={0.6}
            fill="#a8432a"
          />
        </Katori>
      </>
    ),
  },
};

function Puffed({ x, y, r, seed }: { x: number; y: number; r: number; seed: number }) {
  return (
    <>
      <path
        d={blob(x, y, r, r * 0.94, seed, 0.05, 12)}
        fill="#2b1230"
        opacity=".3"
        transform="translate(1.500 3.500)"
      />
      <path d={blob(x, y, r, r * 0.94, seed, 0.05, 12)} fill="#b56f1e" />
      <path d={blob(x - 1, y - 1.4, r * 0.94, r * 0.87, seed, 0.05, 12)} fill="#e8a743" />
      <path d={blob(x - r * 0.12, y - r * 0.16, r * 0.76, r * 0.68, seed, 0.06, 12)} fill="#f7c76a" />
      <path d={blob(x - r * 0.24, y - r * 0.32, r * 0.42, r * 0.3, seed, 0.1, 10)} fill="#ffe4a0" />
      <path d={blob(x - r * 0.32, y - r * 0.42, r * 0.17, r * 0.1, seed, 0.1, 8)} fill="#fff8e0" />
      <path
        d={each(scatter(8, x, y, r * 0.7, r * 0.66, seed), ([px, py], i) =>
          blob(px, py, 1.3 + (i % 3) * 0.7, 1 + (i % 3) * 0.5, i, 0.3, 7),
        )}
        fill="#c67c26"
        opacity=".65"
      />
    </>
  );
}
