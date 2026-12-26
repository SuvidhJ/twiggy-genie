import { arc, blob, box, dash, dot, each, leaf, scatter } from '../draw.ts';
import { Ball, Beads, Gravy } from '../food.tsx';
import { Mint, Peanuts, Specks, Strands } from '../garnish.tsx';
import { Bowl, China, Shadow } from '../ware.tsx';
import type { Dishes } from './dish.ts';

/** Slivers of pistachio. */
const Pistachio = ({ count, x, y, r, seed }: { count: number; x: number; y: number; r: number; seed: number }) => {
  const d = (dy: number) =>
    each(scatter(count, x, y + dy, r, r, seed), ([px, py], i) => leaf(px, py, 4.6, i * 53, 0.3));
  return (
    <>
      <path d={d(0.6)} fill="#3c6420" />
      <path d={d(0)} fill="#a3cf52" />
    </>
  );
};

export const SWEETS: Dishes = {
  'gulab jamun': {
    tint: 'brinjal',
    art: () => (
      <>
        <Bowl rim="#fffdf8" wall="#d3c5b2" light="#ffffff" />
        <circle cx="50" cy="50" r="43.700" fill="none" stroke="#2f6fa8" strokeWidth="1.600" strokeDasharray="4 3" />
        <Gravy r={41} edge="#a8590c" fill="#e8982a" light="#ffc964" seed={3} />
        <Ball x={50} y={31} r={18} shade="#4a1709" fill="#8f3a18" light="#f3b78a" />
        <Ball x={33} y={60} r={18} shade="#4a1709" fill="#8f3a18" light="#f3b78a" />
        <Ball x={67} y={62} r={18} shade="#4a1709" fill="#8f3a18" light="#f3b78a" />
        <path
          d={arc(50, 31, 13.5, 20, 95) + arc(33, 60, 13.5, 20, 95) + arc(67, 62, 13.5, 20, 95)}
          fill="none"
          stroke="#c96a34"
          strokeWidth="1.800"
          strokeLinecap="round"
        />
      </>
    ),
  },
  rasmalai: {
    tint: 'sky',
    art: () => (
      <>
        <Bowl rim="#7fb6c9" wall="#3f7a90" light="#e6f7fb" />
        <Gravy r={41} edge="#e0a92c" fill="#ffe08a" light="#fff6cf" seed={7} />
        {[
          [50, 30, 2],
          [32, 58, 5],
          [67, 60, 8],
        ].map(([x, y, seed]) => (
          <g key={x}>
            <path d={blob(x!, y! + 2, 18.5, 17, seed!, 0.05, 12)} fill="#c98a14" opacity=".6" />
            <path d={blob(x!, y!, 18, 16.5, seed!, 0.05, 12)} fill="#efc86a" />
            <path d={blob(x! - 0.8, y! - 1, 16.4, 14.6, seed!, 0.05, 12)} fill="#fff3cd" />
            <path d={blob(x! - 3, y! - 3.5, 9.5, 7.5, seed!, 0.1, 10)} fill="#fffdf2" />
            <Pistachio count={7} x={x! + 1} y={y!} r={8} seed={seed!} />
          </g>
        ))}
        <Strands at={scatter(15, 50, 50, 35, 35, 4)} stroke="#d9480f" length={5} width={0.9} seed={3} />
      </>
    ),
  },
  'fruit custard': {
    tint: 'chilli',
    art: () => (
      <>
        <ellipse cx="52" cy="93" rx="25" ry="4.500" fill="#2b1230" opacity=".22" />
        {/* A footed glass, seen a little from above. */}
        <path d="M46 74H54V86H46Z" fill="#a9cbd3" />
        <ellipse cx="50" cy="89.500" rx="22" ry="5" fill="#8fb6c0" />
        <ellipse cx="49.500" cy="88.300" rx="21.500" ry="4.600" fill="#d9eef2" />
        <path d="M7 38C9 64 26 79 50 79C74 79 91 64 93 38Z" fill="#a9cbd3" />
        <path d="M11 40C14 62 29 75 50 75C71 75 86 62 89 40Z" fill="#eeb21c" />
        <path d="M11 40C14 62 29 75 46 75C62 74 76 62 79 40Z" fill="#ffd95c" />
        <path
          d={each(
            [
              [24, 53],
              [38, 65],
              [56, 60],
              [70, 52],
            ],
            ([x, y], i) => blob(x, y, 5, 4, i + 2, 0.15, 8),
          )}
          fill="#f0b52a"
        />
        <path d="M14 46C17 58 24 66 33 70" stroke="#fff8da" strokeWidth="3.400" strokeLinecap="round" fill="none" />
        <ellipse cx="50" cy="38" rx="43" ry="13" fill="#d9eef2" />
        <path d={blob(50, 36.5, 40, 13, 5, 0.03, 15)} fill="#ffe27a" />
        {/* Banana, apple, grapes, pomegranate. */}
        {[
          [27, 31],
          [71, 34],
          [45, 42],
        ].map(([x, y]) => (
          <g key={x}>
            <ellipse cx={x} cy={y! + 1.5} rx="9" ry="6.500" fill="#d9a62c" />
            <ellipse cx={x} cy={y} rx="9" ry="6.200" fill="#fff6d2" />
            <path
              d={each(
                [
                  [-2, -1],
                  [2, -1],
                  [0, 1.5],
                ],
                ([dx, dy]) => dot(x! + dx, y! + dy, 0.8),
              )}
              fill="#a07a3a"
            />
          </g>
        ))}
        <path d="M38 30C39 17 51 12 57 15C57 24 50 32 40 33Z" fill="#fff3cf" />
        <path d="M38 30C39 17 51 12 57 15C50 16 43 21 40 33Z" fill="#cf2438" />
        <path d="M52 30C56 18 68 16 73 21C71 29 62 34 54 33Z" fill="#fff3cf" />
        <path d="M52 30C56 18 68 16 73 21C65 20 58 24 54 33Z" fill="#cf2438" />
        <Ball x={33} y={41} r={5.2} shade="#4a7a1c" fill="#9ccc48" light="#eeffbe" />
        <Ball x={60} y={42} r={5.2} shade="#4a7a1c" fill="#9ccc48" light="#eeffbe" />
        <Ball x={40} y={26} r={5} shade="#3f1440" fill="#7d3480" light="#e3b3e6" />
        <Beads
          at={[
            [52, 36],
            [56, 34],
            [22, 39],
            [79, 39],
            [38, 36],
            [67, 43],
            [50, 47],
            [82, 33],
            [17, 35],
          ]}
          r={2.3}
          shade="#7a0a20"
          fill="#dd1f42"
          light="#ffb9c4"
        />
        <Mint
          at={[
            [50, 24, -60],
            [51, 25, -120],
          ]}
          length={10}
        />
      </>
    ),
  },
  'chocolate brownie': {
    tint: 'sand',
    art: () => (
      <>
        <China band="#a9602a" />
        <path d="M20 62C30 86 76 84 84 60C70 74 36 76 20 62Z" fill="#4a1f0e" />
        <Brownie x={44} y={56} />
        <Brownie x={57} y={34} />
        <path
          d="M33 26C38 32 42 20 47 28C52 36 56 20 62 28C66 34 70 24 76 32"
          fill="none"
          stroke="#2f1208"
          strokeWidth="3.600"
          strokeLinecap="round"
        />
        <path
          d="M33 25.300C38 31 42 19 47 27C52 35 56 19 62 27C66 33 70 23 76 31"
          fill="none"
          stroke="#a5562c"
          strokeWidth="1.100"
          strokeLinecap="round"
        />
      </>
    ),
  },
  'peanut chikki': {
    tint: 'turmeric',
    art: () => (
      <>
        <Shadow d={box(50, 50, 84, 84, 9, 0.03)} by={2.4} />
        <path d={box(50, 50, 84, 84, 9, 0.03)} fill="#fffaf0" />
        <path d="M14 23L84 90M89 16L20 82" stroke="#e3d8c4" strokeWidth="1" />
        <Slab x={33} y={37} turn={-10} seed={4} />
        <Slab x={67} y={36} turn={7} seed={8} />
        <Slab x={50} y={64} turn={-4} seed={6} />
      </>
    ),
  },
};

/** A square brownie, tilted so that two sides show: a cracked top, a dark and moist inside. */
function Brownie({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-29 0L1 14L30 -2V14L1 31L-29 16Z" fill="#2b1230" opacity=".3" transform="translate(1.500 3)" />
      <path d="M-29 -1L1 14V31L-29 15Z" fill="#5a2612" />
      <path d="M1 14L30 -2V13L1 31Z" fill="#35130a" />
      <path d="M-29 -1Q-30 -3 -27 -4.500L-2 -16Q0 -17 2 -16L28 -4.500Q31 -3 29 -1L3 13Q1 14 -1 13Z" fill="#8f4a26" />
      <path d="M-25 -2.500L0 -14L25 -3L1 9Z" fill="#a9602f" />
      <path
        d="M-16 -4L-8 -7L-3 -3L4 -8L12 -5M-6 3L1 0L8 3M-20 -2L-12 1L-8 5"
        fill="none"
        stroke="#6b3218"
        strokeWidth="1.200"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M-20 -4.500L-3 -12" stroke="#dc9a62" strokeWidth="1.800" strokeLinecap="round" />
      <Specks
        at={[
          [-22, 9],
          [-14, 11],
          [-8, 20],
          [-20, 15],
          [-4, 16],
          [9, 17],
          [16, 9],
          [22, 8],
          [12, 21],
        ]}
        r={1.2}
        fill="#210a05"
      />
      <path d="M-25 3L-24 8M-12 15L-11 20" stroke="#8a4526" strokeWidth="1.200" strokeLinecap="round" />
    </g>
  );
}

/** A slab of jaggery, packed with peanuts. */
function Slab({ x, y, turn, seed }: { x: number; y: number; turn: number; seed: number }) {
  const [w, h] = [36, 29];
  return (
    <>
      <path d={box(x + 1.5, y + 4, w, h, turn, 0.14)} fill="#2b1230" opacity=".3" />
      <path d={box(x, y + 2, w, h, turn, 0.14)} fill="#7a3408" />
      <path d={box(x, y, w, h - 1, turn, 0.14)} fill="#c9701a" />
      <g transform={`rotate(${turn} ${x} ${y})`}>
        <Peanuts
          at={[...Array(20).keys()].map(i => [
            x - 13.6 + (i % 5) * 6.8 + ((i * 3) % 4) * 0.4,
            y - 10 + Math.floor(i / 5) * 6.5 + (i % 2) * 0.9,
          ])}
          size={4.3}
          seed={seed}
        />
        <path d={dash(x - 9, y - h / 2 + 1.5, 13, 0)} stroke="#ffd9a0" strokeWidth="1.400" strokeLinecap="round" />
      </g>
    </>
  );
}
