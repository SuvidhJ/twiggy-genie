import { blob, dot, each, scatter, spots } from '../draw.ts';
import { Beads, ChickenLeg, Dice, Egg, Mutton, PEAS, Paneer, Rice, type Tones } from '../food.tsx';
import { Cashews, Chilli, Coriander, FriedOnions, Leaves, Mint, Specks, SpringOnion, Strands } from '../garnish.tsx';
import { China, Copper, Handi, Kadai, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';

const ROAST: Tones = { shade: '#8a330d', fill: '#dc7426', light: '#ffc67d' };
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
    length={5.4}
    width={1.9}
    grains={
      dark
        ? [
            [110, '#eab566'],
            [90, '#ffe6b8'],
            [55, '#d9731f'],
            [30, '#9c4a1a'],
          ]
        : [
            [110, '#ffd45c'],
            [110, '#fff7e0'],
            [60, '#f7901e'],
          ]
    }
  />
);

export const RICE: Dishes = {
  'hyderabadi chicken biryani': {
    tint: 'turmeric',
    art: () => (
      <Handi>
        <Biryani x={50} y={33} rx={37} ry={20} seed={3} />
        <FriedOnions at={scatter(12, 50, 40, 29, 7, 5)} seed={4} />
        <ChickenLeg x={74} y={31} turn={118} s={1.05} {...ROAST} />
        <ChickenLeg x={42} y={31} turn={24} s={1.6} {...ROAST} />
        <Mint at={spots('62 46 -30, 61 47 -110, 19 40 30')} />
      </Handi>
    ),
  },
  'veg dum biryani': {
    tint: 'leaf',
    art: () => (
      <Handi seal>
        <Biryani x={48} y={36} rx={34} ry={17} seed={8} />
        <Dice
          at={spots('50 25, 24 37, 56 43, 76 39, 41 45, 36 22')}
          size={5.5}
          shade="#b9500f"
          fill="#f98a34"
          seed={5}
        />
        <path d="M45 36l11 -4M27 46l10 2M64 47l9 -3" stroke="#2f7a2a" strokeWidth="3.6" strokeLinecap="round" />
        <path
          d="M45 35.2l10 -3.6M27 45.2l9 1.8M64 46.2l8 -2.7"
          stroke="#7cc24a"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <Beads at={spots('46 21, 59 27, 32 40, 51 39, 70 44, 20 42, 66 24, 47 49, 40 37')} r={2.6} {...PEAS} />
        <Cauliflower x={35} y={31} s={1.15} />
        <Cauliflower x={65} y={35} s={1.05} />
        <Cashews at={spots('54 32 20, 36 46 200')} />
        <Mint at={spots('51 21 20, 50 22 160')} />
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
        <Mint at={spots('53 27 30, 51 29 140, 68 64 20, 67 66 100')} />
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
          at={spots('33 34 12, 54 29 -16, 70 45 24, 48 50 6, 29 58 -20, 47 71 18, 68 66 -8')}
          size={12.5}
          spiced
          charred
        />
        <Cashews at={spots('42 41 20, 62 57 200, 37 70 100')} />
        <Mint at={spots('59 38 10, 36 47 120, 57 62 70')} />
      </>
    ),
  },
  'mutton biryani': {
    tint: 'sand',
    art: () => (
      <>
        <Copper />
        <Biryani x={50} y={50} rx={35.5} ry={35.5} seed={11} dark />
        <FriedOnions at={scatter(18, 50, 50, 31, 31, 4)} seed={8} />
        <Mutton x={37} y={37} r={12.5} seed={3} turn={205} {...MUTTON} />
        <Mutton x={63} y={36} r={11.5} seed={6} {...MUTTON} />
        <Mutton x={63} y={62} r={13} seed={8} turn={-20} {...MUTTON} />
        <Mutton x={38} y={64} r={11} seed={12} {...MUTTON} />
        <Mint at={spots('50 50 -30, 49 52 70, 48 51 170')} />
        <Chilli x={51} y={78} length={15} turn={-8} />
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
            [170, '#f3ead3'],
            [130, '#ffffff'],
          ]}
          seed={2}
        />
        <Strands at={scatter(46, 50, 50, 31, 30, 6)} stroke="#6b4016" length={2.9} width={1.1} seed={5} />
        <Leaves at={spots('40 62 -30, 44 64 12')} length={17} fat={0.2} fill="#8a9a52" dark="#5a6a2c" rib="#cfd9a0" />
        <Coriander at={spots('36 38, 59 33, 66 55, 50 47, 32 54, 57 70')} size={3.4} seed={3} />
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
          base="#f3dcae"
          shade="#c59a55"
          length={4.4}
          grains={[
            [120, '#f3d99e'],
            [130, '#fff5da'],
          ]}
          seed={6}
        />
        {/* Soft folds of scrambled egg. */}
        {spots('36 36, 55 32, 69 45, 47 50, 31 56, 64 63, 46 69, 57 47').map(([x, y], i) => (
          <g key={x}>
            <path d={blob(x, y + 1.2, 7, 5.4, i + 2, 0.36, 12)} fill="#c98a1c" />
            <path d={blob(x, y, 6.7, 5, i + 2, 0.36, 12)} fill="#ffd44f" />
            <path d={blob(x - 0.8, y - 0.9, 4.2, 2.8, i + 5, 0.4, 10)} fill="#fff4bd" />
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
            [140, '#ee7a2c'],
            [90, '#ffa24e'],
            [45, '#c5341a'],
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
      d="M60 3L96 48M68 2L98.500 41"
      stroke="#2b1230"
      strokeWidth="3.4"
      opacity=".25"
      transform="translate(1.2 2.4)"
    />
    <path d="M60 3L96 48M68 2L98.500 41" stroke={fill} strokeWidth="3.4" />
    <path d="M60 2.8L95 46.5M68 1.8L97.500 39.5" stroke={light} strokeWidth="1" />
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
