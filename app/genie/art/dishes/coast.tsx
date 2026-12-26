import { blob, each, scatter } from '../draw.ts';
import { Beads, Gravy, PEAS, Paneer, Rice } from '../food.tsx';
import { Chilli, Coriander, Leaves, Lemon, OnionRings, Specks } from '../garnish.tsx';
import { Crab, FriedFish, Prawn } from '../sea.tsx';
import { BananaLeaf, Bowl, Kadai, Katori, Steel } from '../ware.tsx';
import type { Dishes } from './dish.ts';

/** A roasted papad: pale, blistered and a little burnt. */
export const Papad = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <path d={blob(x + 1, y + 1.8, r, r, 3, 0.05, 13)} fill="#2b1230" opacity=".28" />
    <path d={blob(x, y, r, r, 3, 0.05, 13)} fill="#d3a04a" />
    <path d={blob(x - 0.3, y - 0.5, r * 0.95, r * 0.94, 3, 0.05, 13)} fill="#f8dc94" />
    <path
      d={each(scatter(12, x, y, r * 0.8, r * 0.8, 6), ([px, py], i) =>
        blob(px, py, r * (0.07 + (i % 3) * 0.03), r * 0.07, i, 0.2, 7),
      )}
      fill="#fff3c8"
    />
    <path
      d={each(scatter(7, x, y, r * 0.86, r * 0.86, 2), ([px, py], i) => blob(px, py, r * 0.08, r * 0.06, i, 0.3, 6))}
      fill="#a9681f"
    />
  </>
);

export const COAST: Dishes = {
  'crab masala': {
    tint: 'sand',
    art: () => (
      <>
        <Kadai />
        <Gravy r={36} edge="#5f1a08" fill="#a83c10" light="#d96a24" oil="#f59a3c" seed={3} />
        <Leaves
          at={[
            [24, 70, 30],
            [66, 78, -20],
          ]}
          length={12}
        />
        <Crab x={50} y={52} s={0.98} />
        <Coriander
          at={[
            [40, 76],
            [60, 74],
            [51, 79],
            [26, 40],
            [74, 40],
          ]}
          size={3.2}
        />
      </>
    ),
  },
  'fish fry': {
    tint: 'leaf',
    art: () => (
      <>
        <BananaLeaf />
        <OnionRings
          at={[
            [22, 25],
            [34, 20],
            [80, 78],
          ]}
          r={7}
        />
        <Lemon x={78} y={23} r={10} />
        <Lemon x={26} y={78} r={10} half turn={-20} />
        <FriedFish x={48} y={50} turn={-12} s={1.12} />
        <Coriander
          at={[
            [44, 82],
            [49, 79],
            [66, 76],
            [59, 21],
          ]}
          size={3.2}
        />
      </>
    ),
  },
  'prawn curry': {
    tint: 'turmeric',
    art: () => (
      <>
        <Bowl rim="#3f6f8a" wall="#1f4257" light="#c4e3ee" />
        <Gravy r={41} edge="#b8590c" fill="#f7a52e" light="#ffd06a" oil="#e8641c" seed={5} />
        <Prawn x={33} y={34} turn={-20} s={1.18} />
        <Prawn x={66} y={33} turn={50} s={1.18} />
        <Prawn x={69} y={65} turn={130} s={1.18} />
        <Prawn x={35} y={66} turn={-80} s={1.18} />
        <Leaves
          at={[
            [46, 50, -34],
            [50, 52, 20],
            [50, 50, 100],
          ]}
          length={12}
        />
        <Specks at={scatter(16, 50, 50, 35, 35, 3)} r={0.8} fill="#3a2016" />
        <Chilli x={51} y={79} length={15} turn={-8} red />
      </>
    ),
  },
  'veg thali': {
    tint: 'brinjal',
    art: () => (
      <>
        <Steel />
        <Papad x={29} y={70} r={18} />
        <Rice
          x={56}
          y={62}
          rx={20}
          ry={18}
          base="#f6efdd"
          shade="#cbbd9c"
          length={4.2}
          width={1.3}
          grains={[[60, '#ffffff']]}
          seed={3}
        />
        <Katori x={19.5} y={40} r={11.5}>
          <Gravy x={19.5} y={40} r={9.7} edge="#a8700c" fill="#f3b52a" light="#ffd977" />
          <Coriander
            at={[
              [18, 39],
              [22, 42],
            ]}
            size={1.9}
          />
        </Katori>
        <Katori x={37} y={21} r={12}>
          <Gravy x={37} y={21} r={10} edge="#8f2408" fill="#de5a20" light="#ff9a55" />
          <Paneer
            at={[
              [34, 20, 10],
              [40, 23, -20],
            ]}
            size={5.6}
          />
        </Katori>
        <Katori x={63} y={21} r={12}>
          <Gravy x={63} y={21} r={10} edge="#23501a" fill="#4f8a2c" light="#86bd52" />
          <Beads
            at={[
              [60, 19],
              [66, 22],
              [62, 25],
              [66, 17],
            ]}
            r={1.5}
            {...PEAS}
          />
        </Katori>
        <Katori x={80.5} y={40} r={11.5}>
          <Gravy x={80.5} y={40} r={9.7} edge="#d5d3c6" fill="#fdfcf6" light="#e9e7da" />
          <Specks
            at={[
              [78, 39],
              [83, 42],
              [81, 36],
            ]}
            r={0.7}
            fill="#a8432a"
          />
        </Katori>
        <Lemon x={81} y={62} r={6.5} half turn={-30} />
        <Chilli x={49} y={41} length={12} turn={-16} />
        <Specks
          at={[
            [70, 80],
            [73, 78],
            [71, 77],
          ]}
          r={2}
          fill="#b3300f"
        />
      </>
    ),
  },
};
