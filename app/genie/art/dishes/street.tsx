import { blob, box, dash, dashes, dot, each, scatter, slice, spots, turned } from '../draw.ts';
import { Ball, Beads, Dice, Gravy, Lump } from '../food.tsx';
import { Butter, Chilli, Coriander, Lemon, Mint, OnionRings, Peanuts, Strands } from '../garnish.tsx';
import { Board, Katori, Newsprint, Shadow, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';

/** Fine fried noodles of gram flour. */
const Sev = ({
  x,
  y,
  rx,
  ry,
  count,
  seed,
}: {
  x: number;
  y: number;
  rx: number;
  ry: number;
  count: number;
  seed: number;
}) => {
  const d = dashes(scatter(count, x, y, rx, ry, seed), 5, seed, 0.6);
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke="#a86a08" strokeWidth="1.6" transform="translate(.2 .7)" />
      <path d={d} stroke="#ffcb3a" strokeWidth="1.2" />
    </g>
  );
};

/** A pav from above: square, because it was torn from its neighbours, and glossy. */
const Pav = ({ x, y, size, turn }: { x: number; y: number; size: number; turn: number }) => (
  <>
    <path d={box(x + 1.5, y + 3, size, size, turn, 0.4)} fill="#2b1230" opacity=".3" />
    <path d={box(x, y + 0.8, size, size, turn, 0.4)} fill="#f3dcaa" />
    <path d={box(x, y - 0.4, size * 0.96, size * 0.95, turn, 0.42)} fill="#a9581a" />
    <path d={box(x - 0.8, y - 1.5, size * 0.84, size * 0.82, turn, 0.46)} fill="#d98a35" />
    <path d={box(x - size * 0.09, y - size * 0.12, size * 0.56, size * 0.5, turn, 0.6)} fill="#f0b25a" />
    <path
      d={dash(x - size * 0.13, y - size * 0.24, size * 0.36, turn)}
      stroke="#ffe9bd"
      strokeWidth={size * 0.08}
      strokeLinecap="round"
    />
  </>
);

export const STREET: Dishes = {
  'vada pav': {
    tint: 'turmeric',
    art: () => (
      <>
        <Newsprint />
        <path d="M11 62C8 80 16 91 50 91C84 91 92 80 89 62Z" fill="#2b1230" opacity=".3" transform="translate(1.5 3)" />
        {/* A pav is white at the sides, where it was torn from its neighbours. */}
        <path d="M11 60C8 80 16 90 50 90C84 90 92 80 89 60Z" fill="#a9581a" />
        <path d="M11 60C9 77 17 85 50 85C83 85 91 77 89 60Z" fill="#e9c88a" />
        <path d="M11 60C10 74 18 81 48 81C76 81 88 74 87 60Z" fill="#fbe9c4" />
        <path d="M17 38H83C80 46 81 55 86 62C70 68 30 68 14 62C19 55 20 46 17 38Z" fill="#6b1a0c" />
        <path
          d="M16 58C22 55 28 62 38 59H64C74 63 80 56 84 58C86 60 86 62 85 63C66 70 34 70 15 63C14 62 14 60 16 58Z"
          fill="#4f8a2c"
        />
        <path
          d="M17 48C24 45 28 54 38 50H64C74 54 78 46 83 49C86 51 86 55 84 56C78 53 70 60 62 57H36C28 61 20 53 16 56C13 54 14 50 17 48Z"
          fill="#cf2a14"
        />
        {/* The vada is a ball, and it bulges out of its pav. */}
        <Lump
          d={blob(50, 55, 27, 22, 2, 0.03, 16)}
          x={50}
          y={55}
          shade="#9a4f10"
          fill="#eba436"
          light="#ffdc85"
          lift={2}
        />
        <path
          d={each(scatter(22, 50, 56, 24, 19, 6), ([x, y], i) =>
            blob(x, y, 1.2 + (i % 3) * 0.6, 1 + (i % 2) * 0.5, i, 0.3, 6),
          )}
          fill="#c06f17"
          opacity=".75"
        />
        <path
          d={each(scatter(16, 47, 53, 20, 15, 3), ([x, y]) => dash(x, y, 1.6, x * 9))}
          stroke="#ffe39a"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <g transform="rotate(-4 50 28)">
          <path
            d="M12 33C11 43 16 48 26 47C42 45 58 45 74 47C84 48 89 43 88 33Z"
            fill="#2b1230"
            opacity=".25"
            transform="translate(0 2)"
          />
          <path d="M12 31C11 42 16 47 26 46C42 44 58 44 74 46C84 47 89 42 88 31Z" fill="#e9c88a" />
          <path d="M12 31C11 40 17 44 27 43C42 41 56 41 70 42.5C80 43 86 39 85 31Z" fill="#fbe9c4" />
          <path
            d="M10 32C7 14 24 6 50 6C76 6 93 14 90 32C89 38 80 36 70 35C56 34 44 34 30 35C20 36 11 38 10 32Z"
            fill="#a9581a"
          />
          <path
            d="M12 30C10 14 26 7 50 7C73 7 88 13 87 28C82 33 72 31 62 30.5C46 30 34 30 26 31.5C18 33 13 33 12 30Z"
            fill="#dc8f39"
          />
          <path d="M18 24C20 14 34 10 52 10C64 10 73 12.5 77 17C60 16 36 17 18 24Z" fill="#f6bf6a" />
          <path d="M27 17C33 13.5 41 12.5 48 12.5" stroke="#fff0cc" strokeWidth="3" strokeLinecap="round" fill="none" />
        </g>
        <Chilli x={76} y={85} length={30} turn={-20} />
        <Chilli x={25} y={87} length={24} turn={12} />
      </>
    ),
  },
  dabeli: {
    tint: 'chilli',
    art: () => (
      <>
        <Shadow d={dot(50, 52, 46, 44)} />
        <circle cx="50" cy="50" r="46.5" fill="#b9bfca" />
        <path
          d={each(
            [...Array(36).keys()].map(i => [i, 0]),
            ([i]) => slice(50, 50, 46, i * 10, i * 10 + 5),
          )}
          fill="#eef1f5"
        />
        <circle cx="50" cy="50" r="37" fill="#d9dee6" />
        {/* The bun behind, the filling heaped in its mouth. */}
        <path
          d="M12 47C10 22 28 8 50 8C72 8 90 22 88 47C86 62 14 62 12 47Z"
          fill="#2b1230"
          opacity=".25"
          transform="translate(1.5 3)"
        />
        <path d="M12 45C10 20 28 7 50 7C72 7 90 20 88 45C86 60 14 60 12 45Z" fill="#a9581a" />
        <path d="M14 42C13 21 30 8.5 50 8.5C69 8.5 85 20 85 40C80 50 20 52 14 42Z" fill="#dc8f39" />
        <path d="M19 33C22 20 35 12.5 50 12.5C60 12.5 69 16 74 22C56 19 34 22 19 33Z" fill="#f3b75f" />
        <path d="M11 62C10 80 24 92 50 92C76 92 90 80 89 62Z" fill="#a9581a" />
        <path d="M11 61C11 76 26 86 50 86C74 86 89 76 89 61Z" fill="#e9c88a" />
        <path d="M11 61C11 74 26 82 48 82C70 82 86 74 87 61Z" fill="#fbe9c4" />
        <ellipse cx="50" cy="59" rx="39.5" ry="17" fill="#e9c88a" />
        <path d={blob(50, 55, 36, 16.5, 4, 0.08, 15)} fill="#5c1a0c" />
        <path d={blob(49, 53, 34, 14.5, 4, 0.08, 15)} fill="#a33a16" />
        <Sev x={50} y={56} rx={37} ry={15} count={64} seed={3} />
        <Peanuts at={scatter(9, 50, 54, 29, 11, 5)} size={3.4} seed={2} />
        <Beads at={scatter(19, 50, 55, 33, 13, 8)} r={2.6} shade="#6b0a1c" fill="#d3183a" light="#ffb3bd" />
        <Coriander at={spots('36 48, 58 45, 68 58, 42 64, 24 57')} size={2.9} />
      </>
    ),
  },
  'pav bhaji': {
    tint: 'sand',
    art: () => (
      <>
        <Steel />
        <Pav x={69} y={28} size={30} turn={8} />
        <Pav x={77} y={59} size={30} turn={-6} />
        <Katori x={36} y={52} r={29}>
          <Gravy x={36} y={52} r={24.6} edge="#7a1a08" fill="#d2481a" light="#f0803c" oil="#ffa04a" seed={5} />
          <path
            d={each(scatter(26, 36, 52, 20, 20, 3), ([x, y], i) => blob(x, y, 2.2, 1.7, i, 0.3, 7))}
            fill="#b5300f"
            opacity=".8"
          />
          <path
            d={each(scatter(16, 35, 51, 19, 19, 6), ([x, y], i) => blob(x, y, 1.9, 1.4, i, 0.3, 7))}
            fill="#f79a4c"
          />
          <Beads at={spots('26 44, 47 60, 30 64, 50 47')} r={1.8} shade="#2f6b22" fill="#6fb63a" light="#d3f09a" />
          <Butter x={36} y={51} s={1.1} />
          <Coriander at={spots('25 56, 46 41, 41 66, 30 39')} size={2.8} />
        </Katori>
        <OnionRings at={spots('57 81')} r={6} />
        <Lemon x={71} y={80} r={8} half turn={-20} />
      </>
    ),
  },
  'bhel puri': {
    tint: 'turmeric',
    art: () => (
      <>
        <ellipse cx="54" cy="94" rx="18" ry="3.5" fill="#2b1230" opacity=".22" />
        {/* A cone rolled from a sheet of newspaper. */}
        <path d="M12 39L47 96Q50 99 53 96L88 39Z" fill="#c9bb9f" />
        <path d="M12 39L47 96Q49 98 50 97L66 39Z" fill="#f7efdd" />
        <path
          d="M22 50H44M25 55H45M28 60H46M31 65H47M34 70H47.500M37 75H48M40 80H48.500M50 50H63M50 55H61.500M50 60H60M50.500 65H58.500M50.500 70H57M50.500 75H55.500"
          stroke="#8d8496"
          strokeWidth="1.3"
          opacity=".65"
        />
        <path d="M66 39L50 97" stroke="#a5987c" strokeWidth="1" />
        <path d="M71 47L83 46M69 54L79 53M67 61L74 60M65 68L70 67" stroke="#8d8496" strokeWidth="1.3" opacity=".5" />
        <ellipse cx="50" cy="39" rx="40" ry="11" fill="#e3d6ba" />
        <path d={blob(50, 32, 38, 18, 6, 0.09, 15)} fill="#a06a24" />
        <path d={blob(50, 31, 37, 17, 6, 0.09, 15)} fill="#e6bd72" />
        <g fill="none" strokeLinecap="round">
          <path
            d={dashes(scatter(74, 50, 30, 36, 17, 4), 2.2, 4)}
            stroke="#b98a4a"
            strokeWidth="4.4"
            transform="translate(.4 .9)"
          />
          <path d={dashes(scatter(74, 50, 30, 36, 17, 4), 2.2, 4)} stroke="#fff3d6" strokeWidth="3.4" />
        </g>
        <Sev x={50} y={29} rx={35} ry={16} count={44} seed={7} />
        <Dice at={scatter(9, 50, 30, 31, 14, 3)} size={4} shade="#8f1a10" fill="#ee4a30" />
        <Dice at={scatter(8, 51, 29, 31, 13, 9)} size={3.4} shade="#8a3a6c" fill="#eeb4d2" seed={4} />
        <Peanuts at={scatter(7, 50, 31, 29, 12, 6)} size={3} seed={6} />
        <Coriander at={spots('34 23, 52 19, 68 27, 45 36, 78 37, 24 34, 60 40')} size={3} />
      </>
    ),
  },
  'pani puri': {
    tint: 'leaf',
    art: () => (
      <>
        <Steel />
        {[-90, -30, 30, 90, 150, 210].map((angle, i) => {
          const [dx, dy] = turned([31.5, 0], angle);
          return <Puri key={angle} x={50 + dx} y={50 + dy} seed={i + 2} />;
        })}
        <Katori x={50} y={50} r={19.5}>
          <Gravy x={50} y={50} r={16.4} edge="#2f5210" fill="#6f9e26" light="#a9cf4c" seed={4} />
          <Beads
            at={spots('43 47, 55 56, 58 48, 47 57, 51 43')}
            r={1.9}
            shade="#a8780c"
            fill="#ffd34a"
            light="#fff3b8"
          />
          <Mint at={spots('50 50 -20, 49 51 100, 48 50 200')} length={8} />
        </Katori>
      </>
    ),
  },
  'chicken kathi roll': {
    tint: 'sky',
    art: () => (
      <>
        <Board degrees={-4} />
        <Roll x={35} y={52} turn={14} seed={3} />
        <Roll x={65} y={50} turn={14} seed={7} />
      </>
    ),
  },
};

/** A puri with its top tapped in, full of potato, chickpeas and green pani. */
function Puri({ x, y, seed }: { x: number; y: number; seed: number }) {
  return (
    <>
      <Ball x={x} y={y} r={13.5} shade="#a8611a" fill="#efb556" light="#fff3cc" />
      <path
        d={each(scatter(7, x, y, 11, 11, seed), ([px, py], i) => dot(px, py, 0.7 + (i % 2) * 0.5))}
        fill="#c98528"
      />
      <path d={blob(x + 0.8, y + 1.2, 8, 7, seed, 0.2, 9)} fill="#fbd98c" />
      <path d={blob(x + 1, y + 1.6, 7.2, 6.2, seed, 0.2, 9)} fill="#3f5c10" />
      <path d={blob(x + 1.2, y + 2.6, 6.2, 4.8, seed, 0.15, 9)} fill="#88b52e" />
      <Dice
        at={spots('-2.5 -.5, 3 -1, .5 4').map(([dx, dy]) => [x + 1 + dx, y + 1.5 + dy])}
        size={3.4}
        shade="#c99a3c"
        fill="#fff0b4"
        seed={seed}
      />
      <Beads
        at={spots('.5 .8, 4.5 3, -3 3.5').map(([dx, dy]) => [x + 1 + dx, y + 1.5 + dy])}
        r={1.7}
        shade="#5c2c0c"
        fill="#b5702c"
        light="#f0c088"
      />
    </>
  );
}

/** A paratha rolled around chicken, its lower half in paper. */
function Roll({ x, y, turn, seed }: { x: number; y: number; turn: number; seed: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path d="M-13 -34H13L12 38Q0 43 -12 38Z" fill="#2b1230" opacity=".3" transform="translate(2.5 2.5)" />
      <path d="M-13 -34Q0 -26 13 -34V10H-13Z" fill="#b0702a" />
      <path d="M-13 -34Q0 -26 8 -30V10H-13Z" fill="#ecbd6e" />
      <path d="M-9 -30V8" stroke="#fbdf9f" strokeWidth="3" />
      <path
        d={each(scatter(9, -1, -10, 10, 14, seed), ([px, py], i) => blob(px, py, 1.5 + (i % 3) * 0.6, 1.2, i, 0.3, 7))}
        fill="#a9601f"
        opacity=".85"
      />
      <ellipse cx="0" cy="-34" rx="13.5" ry="7.5" fill="#d99b48" />
      <ellipse cx="0" cy="-34.5" rx="11.5" ry="6" fill="#5a2a10" />
      {spots('-6 -36, 5 -38, 0 -33.5, 7 -33').map(([px, py], i) => (
        <g key={px}>
          <Lump
            d={blob(px, py, 5, 4.2, seed + i, 0.2, 7)}
            x={px}
            y={py}
            shade="#8f3a0e"
            fill="#dd7a2a"
            light="#ffc98a"
            lift={0.6}
          />
        </g>
      ))}
      <Strands
        at={spots('-9 -33, -2 -39, 4 -34, 10 -36, -4 -31')}
        stroke="#b04a86"
        length={6}
        width={1.6}
        seed={seed}
      />
      <Strands
        at={spots('-9 -33.4, -2 -39.4, 4 -34.4, 10 -36.4, -4 -31.4')}
        stroke="#f6cfe2"
        length={6}
        width={0.9}
        seed={seed}
      />
      <Coriander at={spots('-6 -40, 2 -30, 8 -39')} size={2.2} />
      <path d="M-14.5 -4L-8 -8L-2 -4L5 -8L14.500 -3L12 38Q0 43 -12 38Z" fill="#c9bfae" />
      <path d="M-14.5 -4L-8 -8L-2 -4L5 -8L8 -6L7 40.3Q-4 41.5 -12 38Z" fill="#fffaf0" />
      <path d="M-13.8 6L13.800 2L13.300 9L-13.3 13ZM-12.8 21L12.800 17L12.400 24L-12.4 28Z" fill="#d5402a" />
    </g>
  );
}
