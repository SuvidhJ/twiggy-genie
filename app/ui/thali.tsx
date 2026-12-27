// The picture on the first page: a thali seen from above, on a banana leaf. It is made of the same parts as the small
// pictures of the dishes, only with more on the plate.
import { Papad } from '../genie/art/dishes/coast.tsx';
import { Puffed } from '../genie/art/dishes/curries.tsx';
import { blob, each, scatter, spots, turned, type Point } from '../genie/art/draw.ts';
import { Ball, Beads, Dice, Gravy, Paneer, Rice } from '../genie/art/food.tsx';
import { Butter, Chilli, Coriander, Cream, Lemon, Mint, OnionRings, Specks, Strands } from '../genie/art/garnish.tsx';
import { Katori, Steel } from '../genie/art/ware.tsx';

const LEAF = 'M-10 336C44 130 236 -6 522 16C508 236 352 442 98 466C38 474 -6 424 -10 336Z';
const RIB = 'M4 448C140 262 312 96 520 17';

/** Where a curve is at `t`: the veins have to end just inside the edge of the leaf. */
const on = ([a, b, c, d]: Point[], t: number): Point => {
  const mix = (i: 0 | 1) =>
    (1 - t) ** 3 * a![i] + 3 * (1 - t) ** 2 * t * b![i] + 3 * (1 - t) * t * t * c![i] + t ** 3 * d![i];
  return [mix(0), mix(1)];
};
const veins = (edge: Point[], bend: number) =>
  [...Array(19).keys()]
    .map(i => {
      const t = 0.03 + i * 0.049;
      const [[x, y], [ex, ey]] = [on(spots('4 448, 140 262, 312 96, 520 17'), t), on(edge, Math.min(0.99, t + 0.09))];
      const [dx, dy] = [(ex - x) * 0.93, (ey - y) * 0.93];
      return `M${x.toFixed(1)} ${y.toFixed(1)}q${(dx * 0.5 - dy * bend).toFixed(1)} ${(dy * 0.5 + dx * bend).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`;
    })
    .join('');

/** Where the five small bowls stand: along the far edge of the plate. */
const [DAL, PANEER, PALAK, CHOLE, RAITA] = [-164, -127, -90, -53, -16].map(angle => {
  const [dx, dy] = turned([30, 0], angle);
  return { x: 50 + dx, y: 50 + dy, r: 9.4 };
}) as [Place, Place, Place, Place, Place];
type Place = { x: number; y: number; r: number };

/** The same places, counted from the middle of a bowl. */
const near = ({ x, y }: Place, text: string) => spots(text).map(([dx, dy, turn]) => [x + dx, y + dy, turn] as Point);

export function Thali() {
  return (
    <svg
      viewBox="-12 0 534 474"
      role="img"
      aria-label="A thali with dal, paneer, palak, chole, raita, rice, puris, a papad and gulab jamun"
    >
      <path d={LEAF} fill="#2b1230" opacity=".18" transform="translate(5 8)" />
      <path d={LEAF} fill="#2f7a3c" />
      <path d="M-10 336C44 130 236 -6 522 16L520 17C312 96 140 262 4 448C-6 420 -12 380 -10 336Z" fill="#4d9f4b" />
      <g fill="none" strokeWidth="2.6" strokeLinecap="round">
        <path d={veins(spots('-10 336, 44 130, 236 -6, 522 16'), -0.12)} stroke="#74ba62" />
        <path d={veins(spots('40 470, 352 442, 508 236, 522 16'), 0.12)} stroke="#4a9449" />
        <path d={RIB} stroke="#c4e08a" strokeWidth="6.5" />
        <path d={RIB} stroke="#eef7c4" strokeWidth="1.6" transform="translate(-1 -1.6)" />
      </g>

      <g transform="translate(57 42) scale(4.06)">
        <circle cx="52.2" cy="53.8" r="47" fill="#2b1230" opacity=".22" />
        <Steel />

        <Papad x={52} y={49} r={14} />
        <Rice
          x={61}
          y={65}
          rx={16.5}
          ry={15}
          base="#f6efdd"
          shade="#cbbd9c"
          length={2.9}
          width={0.95}
          seed={6}
          grains={[
            [150, '#fbf6e6'],
            [150, '#ffffff'],
            [16, '#f7a52e'],
          ]}
        />
        <Butter x={61} y={62} s={0.48} />
        <Mint at={spots('65 69 -20, 64 70 60')} length={5} />

        <Puffed x={31} y={59} r={13.5} seed={8} />
        <Puffed x={27} y={73} r={12} seed={5} />
        <Puffed x={43} y={76} r={13.5} seed={4} />

        <Katori {...DAL}>
          <Gravy {...DAL} r={7.9} edge="#a8700c" fill="#f3b52a" light="#ffd977" oil="#d9731f" />
          <Specks at={scatter(16, DAL.x, DAL.y, 5.5, 5.5, 4)} r={0.32} fill="#4a2410" />
          <Chilli x={DAL.x} y={DAL.y - 0.5} length={7.5} turn={-24} red />
          <Coriander at={near(DAL, '-3.5 2, 3.5 2.5, .5 4')} size={1.2} />
        </Katori>
        <Katori {...PANEER}>
          <Gravy {...PANEER} r={7.9} edge="#8f2408" fill="#e2631f" light="#ff9f55" oil="#ffc07a" seed={4} />
          <Cream {...PANEER} r={5.5} turn={40} />
          <Paneer at={near(PANEER, '-3 -2 12, 2.6 -2.8 -16, 2.8 2.8 24, -2.6 3 -8')} size={4} />
          <Coriander at={near(PANEER, '.2 .4, -.8 -.2')} size={1.2} />
        </Katori>
        <Katori {...PALAK}>
          <Gravy {...PALAK} r={7.9} edge="#23501a" fill="#4f8a2c" light="#86bd52" seed={7} />
          <Paneer at={near(PALAK, '-2.8 -1.5 -14, 2.9 -2 20, .6 3.2 4')} size={4} />
          <Strands at={near(PALAK, '-.5 -4, -4 2.5, 4 2.5, 0 0')} stroke="#ffd98a" length={2.4} width={0.5} />
        </Katori>
        <Katori {...CHOLE}>
          <Gravy {...CHOLE} r={7.9} edge="#3a1408" fill="#7c3512" light="#a85a26" seed={3} />
          <Beads
            at={scatter(26, CHOLE.x, CHOLE.y, 6.5, 6.5, 5)}
            r={1.15}
            shade="#5c2508"
            fill="#dba04a"
            light="#ffe2a8"
          />
          <Coriander at={near(CHOLE, '-2 -2, 3 1, -1 3.5')} size={1.2} />
        </Katori>
        <Katori {...RAITA}>
          <Gravy {...RAITA} r={7.9} edge="#d5d3c6" fill="#fdfcf6" light="#e9e7da" />
          <Dice at={scatter(9, RAITA.x, RAITA.y, 5.2, 5.2, 3)} size={1.5} shade="#8fb860" fill="#cfe8a0" />
          <Beads
            at={scatter(6, RAITA.x, RAITA.y, 4.8, 4.8, 8)}
            r={0.7}
            shade="#7a0a20"
            fill="#dd1f42"
            light="#ffb9c4"
          />
          <Mint at={near(RAITA, '0 0 -60, 0 0 -130')} length={3.6} />
        </Katori>

        {/* Gulab jamun in its syrup. */}
        <Katori x={82} y={66} r={9.4}>
          <Gravy x={82} y={66} r={7.9} edge="#a8590c" fill="#e8982a" light="#ffc964" />
          <Ball x={79} y={64} r={4} shade="#4a1709" fill="#8f3a18" light="#f3b78a" />
          <Ball x={85.5} y={67.5} r={4} shade="#4a1709" fill="#8f3a18" light="#f3b78a" />
        </Katori>

        <OnionRings at={spots('58 86, 62.5 84.5')} r={3} />
        <Lemon x={69} y={82} r={4.2} half turn={-24} />
        <Chilli x={31} y={46.5} length={9} turn={-14} />
        <path d={blob(76, 78.5, 3.2, 2, 3, 0.2, 9)} fill="#8f1f0c" />
        <path
          d={each(spots('74.8 78, 77.2 78.8'), ([x, y], i) => blob(x, y, 1.3, 0.9, i + 2, 0.2, 7))}
          fill="#e0702a"
        />
      </g>

      {/* Steam: the page may move it, so each breath has its own path. Where it ends, a little magic. */}
      <g fill="#fffdf6">
        {spots('172 112, 262 88, 352 112').map(([x, y], i) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${i % 2 ? 1 : -1} 1)`}>
            <path
              className="steam"
              opacity=".72"
              d="M-5 0C-19 -15 13 -26 2 -43C-7 -57 -3 -69 10 -80C5 -66 7 -58 14 -45C25 -25 -7 -15 5 0Z"
            />
          </g>
        ))}
        {spots('118 40 1, 214 22 .6, 398 24 .8, 140 74 .5').map(([x, y, s]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path className="sparkle" d="M0 -17C2 -5 5 -2 17 0C5 2 2 5 0 17C-2 5 -5 2 -17 0C-5 -2 -2 -5 0 -17Z" />
          </g>
        ))}
      </g>
    </svg>
  );
}
