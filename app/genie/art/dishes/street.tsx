import { blob, box, dash, dashes, dot, each, scatter, slice } from '../draw.ts';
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
      <path d={d} stroke="#a86a08" strokeWidth="1.600" transform="translate(.2 .7)" />
      <path d={d} stroke="#ffcb3a" strokeWidth="1.200" />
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

const TOP_BUN = 'M9 48C8 24 28 10 50 10C72 10 92 24 91 48C91 53 87 55 82 54.500C62 52 38 52 18 54.500C13 55 9 53 9 48Z';

export const STREET: Dishes = {
  'vada pav': {
    tint: 'turmeric',
    art: () => (
      <>
        <Newsprint />
        <path
          d="M12 66C11 82 18 90 50 90C82 90 89 82 88 66Z"
          fill="#2b1230"
          opacity=".3"
          transform="translate(1.500 3)"
        />
        <path d="M12 64C11 82 18 89 50 89C82 89 89 82 88 64Z" fill="#a9581a" />
        <path d="M12 64C12 78 20 84 50 84C80 84 88 78 88 64Z" fill="#e8b566" />
        <path d="M13 64C24 70 76 70 87 64L86 70C70 76 30 76 14 70Z" fill="#fbe7bd" />
        {/* The vada, wider than its bun. */}
        <path d="M15 57C15 44 30 38 50 38C70 38 85 44 85 57C85 69 70 75 50 75C30 75 15 69 15 57Z" fill="#8a4410" />
        <path d="M16 55C17 44 32 39 50 39C68 39 82 44 83 55C82 65 68 71 49 71C31 71 17 65 16 55Z" fill="#dd922d" />
        <path
          d={each(scatter(30, 49, 61, 32, 9, 6), ([x, y], i) =>
            blob(x, y, 1 + (i % 3) * 0.6, 0.9 + (i % 2) * 0.5, i, 0.3, 6),
          )}
          fill="#a9601a"
          opacity=".8"
        />
        <path
          d={each(scatter(14, 45, 60, 26, 7, 3), ([x, y]) => dash(x, y, 1.6, x * 9))}
          stroke="#ffd98a"
          strokeWidth="1.200"
          strokeLinecap="round"
        />
        <path d="M14 56C26 52 34 60 42 57C52 53 56 61 66 57C74 54 80 58 86 55L84 50H16Z" fill="#b3200f" />
        <path
          d="M20 54C28 51 36 57 44 54.500C52 52 58 57 66 54.500"
          stroke="#f0603a"
          strokeWidth="1.600"
          fill="none"
          strokeLinecap="round"
        />
        <path d={TOP_BUN} fill="#a9581a" />
        <path d="M11 46C10 25 29 11 50 11C70 11 88 23 88 44C84 49 66 47 48 47C32 47 18 51 11 46Z" fill="#dc8f39" />
        <path d="M16 39C17 25 32 15 50 15C62 15 72 20 76 27C60 24 34 26 16 39Z" fill="#f3b75f" />
        <path d="M26 25C32 20 40 18 47 18" stroke="#ffeec6" strokeWidth="3.200" strokeLinecap="round" fill="none" />
        <Chilli x={77} y={84} length={30} turn={-16} />
      </>
    ),
  },
  dabeli: {
    tint: 'chilli',
    art: () => (
      <>
        <Shadow d={dot(50, 52, 46, 44)} />
        <circle cx="50" cy="50" r="46.500" fill="#b9bfca" />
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
          transform="translate(1.500 3)"
        />
        <path d="M12 45C10 20 28 7 50 7C72 7 90 20 88 45C86 60 14 60 12 45Z" fill="#a9581a" />
        <path d="M14 42C13 21 30 8.500 50 8.500C69 8.500 85 20 85 40C80 50 20 52 14 42Z" fill="#dc8f39" />
        <path d="M19 33C22 20 35 12.500 50 12.500C60 12.500 69 16 74 22C56 19 34 22 19 33Z" fill="#f3b75f" />
        <path d="M11 62C10 80 24 92 50 92C76 92 90 80 89 62Z" fill="#a9581a" />
        <path d="M11 61C11 76 26 86 50 86C74 86 89 76 89 61Z" fill="#e8b566" />
        <ellipse cx="50" cy="59" rx="39.500" ry="17" fill="#fbe7bd" />
        <path d={blob(50, 55, 36, 16.5, 4, 0.08, 15)} fill="#5c1a0c" />
        <path d={blob(49, 53, 34, 14.5, 4, 0.08, 15)} fill="#a33a16" />
        <Sev x={50} y={56} rx={37} ry={15} count={64} seed={3} />
        <Peanuts at={scatter(9, 50, 54, 29, 11, 5)} size={3.4} seed={2} />
        <Beads at={scatter(19, 50, 55, 33, 13, 8)} r={2.6} shade="#6b0a1c" fill="#d3183a" light="#ffb3bd" />
        <Coriander
          at={[
            [36, 48],
            [58, 45],
            [68, 58],
            [42, 64],
            [24, 57],
          ]}
          size={2.9}
        />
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
          <Beads
            at={[
              [26, 44],
              [47, 60],
              [30, 64],
              [50, 47],
            ]}
            r={1.8}
            shade="#2f6b22"
            fill="#6fb63a"
            light="#d3f09a"
          />
          <Butter x={36} y={51} s={1.1} />
          <Coriander
            at={[
              [25, 56],
              [46, 41],
              [41, 66],
              [30, 39],
            ]}
            size={2.8}
          />
        </Katori>
        <OnionRings at={[[57, 81]]} r={6} />
        <Lemon x={71} y={80} r={8} half turn={-20} />
      </>
    ),
  },
  'bhel puri': {
    tint: 'turmeric',
    art: () => (
      <>
        <ellipse cx="54" cy="94" rx="18" ry="3.500" fill="#2b1230" opacity=".22" />
        {/* A cone rolled from a sheet of newspaper. */}
        <path d="M12 39L47 96Q50 99 53 96L88 39Z" fill="#c9bb9f" />
        <path d="M12 39L47 96Q49 98 50 97L66 39Z" fill="#f7efdd" />
        <path
          d="M22 50H44M25 55H45M28 60H46M31 65H47M34 70H47.500M37 75H48M40 80H48.500M50 50H63M50 55H61.500M50 60H60M50.500 65H58.500M50.500 70H57M50.500 75H55.500"
          stroke="#8d8496"
          strokeWidth="1.300"
          opacity=".65"
        />
        <path d="M66 39L50 97" stroke="#a5987c" strokeWidth="1" />
        <path d="M71 47L83 46M69 54L79 53M67 61L74 60M65 68L70 67" stroke="#8d8496" strokeWidth="1.300" opacity=".5" />
        <ellipse cx="50" cy="39" rx="40" ry="11" fill="#e3d6ba" />
        <path d={blob(50, 32, 38, 18, 6, 0.09, 15)} fill="#a06a24" />
        <path d={blob(50, 31, 37, 17, 6, 0.09, 15)} fill="#e6bd72" />
        <g fill="none" strokeLinecap="round">
          <path
            d={dashes(scatter(56, 50, 30, 36, 17, 4), 3.4, 4)}
            stroke="#b98a4a"
            strokeWidth="4.200"
            transform="translate(.4 .9)"
          />
          <path d={dashes(scatter(56, 50, 30, 36, 17, 4), 3.4, 4)} stroke="#fff3d6" strokeWidth="3.400" />
        </g>
        <Sev x={50} y={29} rx={35} ry={16} count={44} seed={7} />
        <Dice at={scatter(9, 50, 30, 31, 14, 3)} size={4} shade="#8f1a10" fill="#ee4a30" />
        <Dice at={scatter(8, 51, 29, 31, 13, 9)} size={3.4} shade="#8a3a6c" fill="#eeb4d2" seed={4} />
        <Peanuts at={scatter(7, 50, 31, 29, 12, 6)} size={3} seed={6} />
        <Coriander
          at={[
            [34, 23],
            [52, 19],
            [68, 27],
            [45, 36],
            [78, 37],
            [24, 34],
            [60, 40],
          ]}
          size={3}
        />
      </>
    ),
  },
  'pani puri': {
    tint: 'leaf',
    art: () => (
      <>
        <Steel />
        {[-90, -30, 30, 90, 150, 210].map((angle, i) => {
          const [x, y] = [50 + 31 * Math.cos((angle * Math.PI) / 180), 50 + 31 * Math.sin((angle * Math.PI) / 180)];
          return (
            <g key={angle}>
              <Ball x={x} y={y} r={13} shade="#a8611a" fill="#eab052" light="#fff0c0" />
              <path d={blob(x + 0.8, y + 0.6, 6.2, 5.4, i + 2, 0.22, 9)} fill="#6b3a0e" />
              <path d={blob(x + 1, y + 1.6, 5.2, 4.2, i + 2, 0.2, 9)} fill="#5a7a1e" />
              <path d={blob(x + 0.6, y + 1.2, 3.6, 2.6, i + 4, 0.25, 8)} fill="#f4dc8a" />
              <circle cx={x + 2.8} cy={y + 2.2} r="1.500" fill="#4a2a12" />
            </g>
          );
        })}
        <Katori x={50} y={50} r={19.5}>
          <Gravy x={50} y={50} r={16.4} edge="#2f5210" fill="#6f9e26" light="#a9cf4c" seed={4} />
          <Beads
            at={[
              [43, 47],
              [55, 56],
              [58, 48],
              [47, 57],
              [51, 43],
            ]}
            r={1.9}
            shade="#a8780c"
            fill="#ffd34a"
            light="#fff3b8"
          />
          <Mint
            at={[
              [50, 50, -20],
              [49, 51, 100],
              [48, 50, 200],
            ]}
            length={8}
          />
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

/** A paratha rolled around chicken, its lower half in paper. */
function Roll({ x, y, turn, seed }: { x: number; y: number; turn: number; seed: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path d="M-13 -34H13V40Q0 45 -13 40Z" fill="#2b1230" opacity=".3" transform="translate(2.500 2.500)" />
      <path d="M-13 -34Q0 -26 13 -34V10H-13Z" fill="#b0702a" />
      <path d="M-13 -34Q0 -26 8 -30V10H-13Z" fill="#ecbd6e" />
      <path d="M-9 -30V8" stroke="#fbdf9f" strokeWidth="3" />
      <path
        d={each(scatter(9, -1, -10, 10, 14, seed), ([px, py], i) => blob(px, py, 1.5 + (i % 3) * 0.6, 1.2, i, 0.3, 7))}
        fill="#a9601f"
        opacity=".85"
      />
      <ellipse cx="0" cy="-34" rx="13.500" ry="7.500" fill="#d99b48" />
      <ellipse cx="0" cy="-34.500" rx="11.500" ry="6" fill="#5a2a10" />
      {[
        [-6, -36],
        [5, -38],
        [0, -33.5],
        [7, -33],
      ].map(([px, py], i) => (
        <g key={px}>
          <Lump
            d={blob(px!, py!, 5, 4.2, seed + i, 0.2, 7)}
            x={px!}
            y={py!}
            shade="#8f3a0e"
            fill="#dd7a2a"
            light="#ffc98a"
            lift={0.6}
          />
        </g>
      ))}
      <Strands
        at={[
          [-9, -33],
          [-2, -39],
          [4, -34],
          [10, -36],
          [-4, -31],
        ]}
        stroke="#b04a86"
        length={6}
        width={1.6}
        seed={seed}
      />
      <Strands
        at={[
          [-9, -33.4],
          [-2, -39.4],
          [4, -34.4],
          [10, -36.4],
          [-4, -31.4],
        ]}
        stroke="#f6cfe2"
        length={6}
        width={0.9}
        seed={seed}
      />
      <Coriander
        at={[
          [-6, -40],
          [2, -30],
          [8, -39],
        ]}
        size={2.2}
      />
      <path d="M-14.500 -4L-8 -8L-2 -4L5 -8L14.500 -3V41Q0 47 -14.500 41Z" fill="#c9bfae" />
      <path d="M-14.500 -4L-8 -8L-2 -4L5 -8L8 -6V44Q-6 45 -14.500 41Z" fill="#fffaf0" />
      <path d="M-14.500 8L14.500 2V10L-14.500 16ZM-14.500 24L14.500 18V26L-14.500 32Z" fill="#d5402a" />
    </g>
  );
}
