import { arc, blob, box, dash, each, scatter } from '../draw.ts';
import { Gravy, Lump, Paneer } from '../food.tsx';
import { Chilli, Peanuts, SpringOnion, Strands } from '../garnish.tsx';
import { Bowl, China, Shadow } from '../ware.tsx';
import { CAPSICUM, ONION, Petals } from './curries.tsx';
import type { Dishes } from './dish.ts';
import { Sticks } from './rice.tsx';

/** Noodles are loops around a few middles that lie close together. */
const Noodles = ({ x, y, r }: { x: number; y: number; r: number }) => {
  const loops = scatter(34, x, y, r * 0.34, r * 0.34, 5).map(([cx, cy], i) => {
    const size = r * (0.22 + ((i * 7) % 11) / 17);
    return arc(cx, cy, size, i * 67, i * 67 + 130 + (i % 4) * 35, size * (0.75 + (i % 3) * 0.12));
  });
  const third = (from: number) => loops.filter((_, i) => i % 3 === from).join('');
  return (
    <g fill="none" strokeLinecap="round">
      <path d={blob(x, y, r, r, 3, 0.05, 16)} fill="#b5721f" />
      <path d={loops.join('')} stroke="#8f5212" strokeWidth="3.300" transform="translate(.3 .9)" />
      <path d={third(0)} stroke="#d9942f" strokeWidth="2.500" />
      <path d={third(1)} stroke="#8f5212" strokeWidth="3.500" />
      <path d={third(1)} stroke="#f0b850" strokeWidth="2.500" />
      <path d={third(2)} stroke="#8f5212" strokeWidth="3.500" />
      <path d={third(2)} stroke="#ffd98a" strokeWidth="2.500" />
    </g>
  );
};

export const CHINESE: Dishes = {
  'veg hakka noodles': {
    tint: 'chilli',
    art: () => (
      <>
        <China band="#c5341a" />
        <Noodles x={50} y={51} r={34} />
        <Strands at={scatter(13, 50, 51, 27, 27, 4)} stroke="#c9590f" length={9} width={2.4} seed={6} />
        <Strands at={scatter(13, 49.7, 50.5, 27, 27, 4)} stroke="#ff9a3c" length={8.6} width={1.5} seed={6} />
        <Strands at={scatter(13, 50, 51, 28, 28, 9)} stroke="#2c6a22" length={10} width={2.6} seed={2} />
        <Strands at={scatter(13, 49.7, 50.5, 28, 28, 9)} stroke="#6fbf42" length={9.6} width={1.6} seed={2} />
        <SpringOnion at={scatter(8, 50, 51, 24, 24, 1)} />
        <Sticks />
      </>
    ),
  },
  'veg manchurian': {
    tint: 'sand',
    art: () => (
      <>
        <Bowl rim="#fffdf8" wall="#cdbfae" light="#ffffff" r={46} />
        <Gravy r={41} edge="#2f1006" fill="#7a3210" light="#b05a22" seed={6} />
        {[
          [33, 34],
          [60, 30],
          [75, 51],
          [48, 53],
          [26, 59],
          [62, 72],
          [41, 76],
        ].map(([x, y], i) => (
          <g key={x}>
            <Lump
              d={blob(x!, y!, 12, 11.5, i + 2, 0.09, 11)}
              x={x!}
              y={y!}
              shade="#4a1a08"
              fill="#a4481a"
              light="#f0a05a"
            />
            <path
              d={arc(x!, y!, 8.5, 205, 262)}
              fill="none"
              stroke="#ffd9a8"
              strokeWidth="1.700"
              strokeLinecap="round"
            />
          </g>
        ))}
        <SpringOnion at={scatter(22, 50, 52, 34, 33, 5)} r={1.9} />
      </>
    ),
  },
  'chilli paneer': {
    tint: 'leaf',
    art: () => (
      <>
        <China band="#1d6b33" />
        <Gravy r={36} edge="#5f1408" fill="#a82c12" light="#d95a2c" seed={2} />
        <Petals
          at={[
            [27, 49, 30],
            [50, 25, -20],
            [74, 45, 60],
            [52, 74, 12],
            [47, 50, 75],
          ]}
          size={12}
          {...CAPSICUM}
        />
        <Petals
          at={[
            [36, 28, 40],
            [67, 31, -10],
            [68, 69, 30],
            [33, 69, -50],
          ]}
          size={10}
          {...ONION}
        />
        {[
          [38, 40, 12],
          [59, 41, -22],
          [38, 60, 30],
          [62, 58, 6],
          [50, 33, 48],
        ].map(([x, y, turn]) => (
          <g key={y}>
            <Paneer at={[[x!, y!, turn!]]} size={13} />
            {/* The red sauce clings to one side of the white cube. */}
            <path d={blob(x! + 2.5, y! + 3, 5, 3.6, x!, 0.3, 8)} fill="#cf3a18" opacity=".9" />
          </g>
        ))}
        <SpringOnion at={scatter(12, 50, 51, 29, 29, 6)} r={1.8} />
        <Chilli x={52} y={64} length={21} turn={-20} />
        <Chilli x={28} y={38} length={14} turn={70} red />
      </>
    ),
  },
  'kung pao chicken': {
    tint: 'brinjal',
    art: () => (
      <>
        <Shadow d={box(50, 50, 90, 90, 0, 0.16)} by={2.6} />
        <path d={box(50, 50.6, 91, 91, 0, 0.16)} fill="#1c4f57" />
        <path d={box(49.7, 49.4, 90, 90, 0, 0.16)} fill="#5fa3a6" />
        <path d={box(50, 50, 74, 74, 0, 0.18)} fill="#2f737b" />
        <path d="M12 38V20Q12 12 20 12H42" fill="none" stroke="#c4e8e4" strokeWidth="1.800" strokeLinecap="round" />
        <path d={blob(50, 51, 35, 33, 5, 0.08, 14)} fill="#7a2c0c" />
        {scatter(15, 50, 50, 29, 28, 4).map(([x, y], i) => (
          <g key={x}>
            <Lump d={blob(x, y, 7.6, 6.6, i + 3, 0.2, 7)} x={x} y={y} shade="#7a300c" fill="#d9822c" light="#ffd08a" />
          </g>
        ))}
        <Peanuts at={scatter(12, 50, 50, 30, 30, 8)} size={3.2} seed={4} />
        <Chilli x={36} y={34} length={20} turn={36} red />
        <Chilli x={65} y={38} length={20} turn={-46} red />
        <Chilli x={37} y={66} length={18} turn={-14} red />
        <Chilli x={64} y={67} length={19} turn={24} red />
        <SpringOnion at={scatter(14, 50, 50, 30, 30, 3)} r={2} />
        <path
          d={each(scatter(16, 50, 50, 31, 30, 2), ([x, y], i) => dash(x, y, 1, i * 40))}
          stroke="#ffe0a8"
          strokeWidth="1.200"
          strokeLinecap="round"
        />
      </>
    ),
  },
};
