import { arc, blob, dot, each, scatter } from '../draw.ts';
import { Beads, ChickenLeg, Dice, Egg, Mutton, PEAS, Paneer, Rice, type Tones } from '../food.tsx';
import { Cashews, Chilli, Coriander, FriedOnions, Leaves, Mint, Specks, SpringOnion, Strands } from '../garnish.tsx';
import { China, Copper, Handi, Kadai, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';

const ROAST: Tones = { shade: '#7a2f0e', fill: '#c9641f', light: '#ffb765' };
export const MUTTON: Tones = { shade: '#4a1a0e', fill: '#85381c', light: '#c97a4c' };

/** White, yellow and saffron grains: dum biryani is never one colour. */
const Biryani = ({
  dark = false,
  ...place
}: {
  x: number;
  y: number;
  rx: number;
  ry: number;
  seed: number;
  dark?: boolean;
}) => (
  <Rice
    {...place}
    base={dark ? '#dc9a45' : '#f3c25a'}
    shade={dark ? '#96551c' : '#c07a22'}
    length={5.2}
    grains={
      dark
        ? [
            [70, '#f0bd6c'],
            [60, '#ffe9bf'],
            [40, '#d9731f'],
            [20, '#9c4a1a'],
          ]
        : [
            [70, '#ffd766'],
            [75, '#fffaea'],
            [44, '#f7901e'],
          ]
    }
  />
);

export const RICE: Dishes = {
  'hyderabadi chicken biryani': {
    tint: 'turmeric',
    art: () => (
      <Handi>
        <Biryani x={50} y={33} rx={39} ry={19} seed={3} />
        <ChickenLeg x={35} y={29} turn={-28} s={1.15} {...ROAST} />
        <ChickenLeg x={65} y={31} turn={206} s={1.15} {...ROAST} />
        <FriedOnions at={scatter(14, 50, 40, 30, 8, 5)} seed={4} />
        <Mint
          at={[
            [48, 18, 30],
            [50, 21, 150],
            [24, 43, 20],
            [76, 45, 170],
          ]}
        />
      </Handi>
    ),
  },
  'veg dum biryani': {
    tint: 'leaf',
    art: () => (
      <Handi>
        {/* The seal of dough that makes it "dum", broken open. */}
        <path
          d={arc(50, 43, 42, 150, 392, 15)}
          fill="none"
          stroke="#c9a468"
          strokeWidth="7"
          strokeLinecap="round"
          transform="translate(0 1)"
        />
        <path d={arc(50, 42, 42, 150, 392, 15)} fill="none" stroke="#f6dfae" strokeWidth="5" strokeLinecap="round" />
        <Biryani x={50} y={34} rx={36} ry={17} seed={8} />
        <Cauliflower x={36} y={26} s={1} />
        <Cauliflower x={66} y={33} s={0.9} />
        <Dice
          at={[
            [50, 24],
            [26, 37],
            [56, 42],
            [76, 38],
            [42, 41],
          ]}
          size={5}
          shade="#b9500f"
          fill="#f98a34"
          seed={5}
        />
        <path d="M46 33l10 -4M30 45l10 2M64 45l9 -3" stroke="#2f7a2a" strokeWidth="3.200" strokeLinecap="round" />
        <path
          d="M46 32.300l9 -3.600M30 44.300l9 1.800M64 44.300l8 -2.700"
          stroke="#7cc24a"
          strokeWidth="1.300"
          strokeLinecap="round"
        />
        <Beads
          at={[
            [46, 19],
            [59, 25],
            [32, 34],
            [51, 37],
            [70, 42],
            [22, 42],
            [62, 20],
            [45, 46],
          ]}
          r={2.4}
          {...PEAS}
        />
        <Cashews
          at={[
            [55, 34, 20],
            [36, 40, 200],
          ]}
        />
        <Mint
          at={[
            [52, 17, 20],
            [51, 18, 160],
          ]}
        />
      </Handi>
    ),
  },
  'egg biryani': {
    tint: 'chilli',
    art: () => (
      <>
        <Kadai />
        <Biryani x={50} y={50} rx={35} ry={35} seed={5} />
        <FriedOnions at={scatter(16, 50, 50, 30, 30, 5)} seed={9} />
        <Egg x={36} y={39} r={11.5} turn={-24} />
        <Egg x={65} y={44} r={11.5} turn={30} />
        <Egg x={46} y={66} r={11.5} turn={4} />
        <Mint
          at={[
            [53, 27, 30],
            [51, 29, 140],
            [68, 64, 20],
            [67, 66, 100],
          ]}
        />
        <Specks at={scatter(12, 50, 50, 22, 22, 3)} r={0.5} fill="#8a2a12" />
      </>
    ),
  },
  'paneer biryani': {
    tint: 'brinjal',
    art: () => (
      <>
        <Copper handles={false} />
        <Biryani x={50} y={50} rx={39} ry={39} seed={7} />
        <FriedOnions at={scatter(14, 50, 50, 34, 34, 2)} seed={6} />
        <Paneer
          at={[
            [33, 34, 12],
            [54, 29, -16],
            [70, 45, 24],
            [48, 50, 6],
            [29, 58, -20],
            [47, 71, 18],
            [68, 66, -8],
          ]}
          size={12.5}
          spiced
          charred
        />
        <Cashews
          at={[
            [42, 41, 20],
            [62, 57, 200],
            [37, 70, 100],
          ]}
        />
        <Mint
          at={[
            [59, 38, 10],
            [36, 47, 120],
            [57, 62, 70],
          ]}
        />
      </>
    ),
  },
  'mutton biryani': {
    tint: 'sand',
    art: () => (
      <>
        <Copper />
        <Biryani x={50} y={50} rx={35} ry={35} seed={11} dark />
        <Mutton x={35} y={38} r={12} seed={3} {...MUTTON} />
        <Mutton x={62} y={36} r={11} seed={6} bone={false} {...MUTTON} />
        <Mutton x={64} y={60} r={12.5} seed={8} {...MUTTON} />
        <Mutton x={39} y={65} r={10} seed={12} bone={false} {...MUTTON} />
        <FriedOnions at={scatter(18, 50, 50, 30, 30, 4)} seed={8} />
        <Mint
          at={[
            [49, 47, -30],
            [48, 49, 60],
            [47, 48, 160],
          ]}
        />
        <Chilli x={50} y={77} length={15} turn={-8} />
      </>
    ),
  },
  'jeera rice': {
    tint: 'sky',
    art: () => (
      <>
        <Steel />
        <path d={blob(50, 51, 35, 34, 4, 0.05, 16)} fill="#2b1230" opacity=".2" transform="translate(1 2)" />
        <Rice
          x={50}
          y={50}
          rx={34}
          ry={33}
          base="#f6efdd"
          shade="#cbbd9c"
          length={6}
          grains={[
            [110, '#fffdf4'],
            [80, '#ffffff'],
          ]}
          seed={2}
        />
        <Strands at={scatter(46, 50, 50, 31, 30, 6)} stroke="#6b4016" length={2.9} width={1.1} seed={5} />
        <Leaves
          at={[
            [40, 62, -30],
            [44, 64, 12],
          ]}
          length={17}
          fat={0.2}
          fill="#8a9a52"
          dark="#5a6a2c"
          rib="#cfd9a0"
        />
        <Coriander
          at={[
            [36, 38],
            [59, 33],
            [66, 55],
            [50, 47],
            [32, 54],
            [57, 70],
          ]}
          size={3.4}
          seed={3}
        />
      </>
    ),
  },
  'egg fried rice': {
    tint: 'sky',
    art: () => (
      <>
        <China band="#2f6fa8" />
        <Rice
          x={50}
          y={51}
          rx={33}
          ry={32}
          base="#ecc987"
          shade="#b98a43"
          length={4.4}
          grains={[
            [90, '#f6dda6'],
            [70, '#fff3d3'],
          ]}
          seed={6}
        />
        {/* Soft folds of scrambled egg. */}
        {[
          [36, 38],
          [58, 34],
          [67, 54],
          [45, 55],
          [34, 65],
          [56, 71],
        ].map(([x, y], i) => (
          <g key={x}>
            <path d={blob(x!, y! + 1.2, 8, 5.8, i + 2, 0.3, 8)} fill="#b97a12" />
            <path d={blob(x!, y!, 7.6, 5.4, i + 2, 0.3, 8)} fill="#ffc93a" />
            <path d={blob(x! - 1.2, y! - 1, 4.6, 2.6, i + 5, 0.3, 8)} fill="#fff0a6" />
          </g>
        ))}
        <Dice at={scatter(8, 50, 51, 27, 26, 4)} size={3} shade="#b9500f" fill="#f98a34" />
        <Beads at={scatter(9, 50, 50, 27, 27, 9)} r={2.2} {...PEAS} />
        <SpringOnion at={scatter(10, 50, 51, 28, 27, 2)} />
        <Sticks />
      </>
    ),
  },
  'schezwan fried rice': {
    tint: 'chilli',
    art: () => (
      <>
        <China glaze="#3a3338" edge="#1f1a20" band="#d5402a" />
        <Rice
          x={50}
          y={51}
          rx={34}
          ry={33}
          base="#d9541c"
          shade="#8f2a0a"
          length={4.4}
          grains={[
            [100, '#ee7a2c'],
            [60, '#ffa24e'],
            [30, '#c5341a'],
          ]}
          seed={9}
        />
        <Dice at={scatter(9, 50, 51, 28, 27, 5)} size={3.6} shade="#2c6420" fill="#69b13a" seed={2} />
        <Dice at={scatter(7, 50, 51, 26, 25, 3)} size={3.2} shade="#a83a08" fill="#ffb02e" seed={7} />
        <SpringOnion at={scatter(14, 50, 51, 29, 28, 7)} r={1.8} />
        <Chilli x={42} y={42} length={21} turn={28} red />
        <Chilli x={62} y={56} length={20} turn={-34} red />
        <Chilli x={41} y={66} length={17} turn={-12} red />
      </>
    ),
  },
};

/** Two chopsticks across the rim. */
export const Sticks = ({ fill = '#a8432a', light = '#e58a62' }: { fill?: string; light?: string }) => (
  <g strokeLinecap="round">
    <path
      d="M60 -1L99 47M68 -3L102 40"
      stroke="#2b1230"
      strokeWidth="3.400"
      opacity=".25"
      transform="translate(1.200 2.400)"
    />
    <path d="M60 -1L99 47M68 -3L102 40" stroke={fill} strokeWidth="3.400" />
    <path d="M60 -1L98 45.600M68 -3L101 38.500" stroke={light} strokeWidth="1" />
  </g>
);

export const Cauliflower = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-3 3Q0 12 3 3Z" fill="#c9cf8a" stroke="#93a052" strokeWidth=".8" />
    <path
      d={dot(-5, 1, 4.2) + dot(0, -3, 5) + dot(5, 1, 4.2) + dot(0, 2, 4)}
      fill="#c9a24e"
      transform="translate(.4 1)"
    />
    <path d={dot(-5, 0, 4) + dot(0, -4, 4.7) + dot(5, 0, 4) + dot(0, 1.5, 3.6)} fill="#fbeec2" />
    <path d={each(scatter(14, 0, -1, 7, 5, 3), ([px, py]) => dot(px, py, 0.7))} fill="#dcb868" />
  </g>
);
