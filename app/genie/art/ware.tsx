// What the food is served in. Everything is lit from the top left: rims are bright there and dark at the bottom right.
import type { ReactNode } from 'react';
import { arc, box, dash, slice, turned } from './draw.ts';

/** What lies on the table: soft, and the same for every dish. */
export const Shadow = ({ d, by = 2 }: { d: string; by?: number }) => (
  <path d={d} transform={`translate(${by * 0.6} ${by})`} fill="#2b1230" opacity=".2" />
);

const Disc = ({ r, dy = 0, fill, dx = 0 }: { r: number; dy?: number; dx?: number; fill: string }) => (
  <circle cx={50 + dx} cy={50 + dy} r={r} fill={fill} />
);

/** A thali of steel, with the two bright wedges that a spun disc shows. */
export const Steel = () => (
  <>
    <circle cx="51.2" cy="52.4" r="46.6" fill="#2b1230" opacity=".2" />
    <Disc r={47} fill="#8b94a5" />
    <Disc r={46.2} dy={-0.6} dx={-0.3} fill="#f3f5f8" />
    <Disc r={42.4} fill="#a5aebd" />
    <Disc r={41.6} dy={0.7} dx={0.3} fill="#d3d9e2" />
    <path d={`${slice(50, 50, 41, 200, 246)}${slice(50, 50, 41, 28, 62)}`} fill="#fff" opacity=".38" />
    <path d={arc(50, 50, 44.4, 190, 280)} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
  </>
);

/** A round plate or a shallow bowl of china. `band` is the painted line on the rim. */
export const China = ({
  band,
  glaze = '#fffdf8',
  edge = '#d9cdbf',
}: {
  band?: string;
  glaze?: string;
  edge?: string;
}) => (
  <>
    <circle cx="51.2" cy="52.6" r="46.4" fill="#2b1230" opacity=".2" />
    <Disc r={47} fill={edge} />
    <Disc r={46.4} dy={-0.6} dx={-0.3} fill={glaze} />
    {band && <circle cx="50" cy="49.6" r="43.4" fill="none" stroke={band} strokeWidth="1.8" />}
    <Disc r={36.6} fill={edge} />
    <Disc r={36} dy={0.8} dx={0.4} fill={glaze} />
  </>
);

/** A deep bowl seen from above: a thick rim, and a wall that darkens towards the food. */
export const Bowl = ({ rim, wall, light, r = 46 }: { rim: string; wall: string; light: string; r?: number }) => (
  <>
    <circle cx="51.4" cy="53" r={r} fill="#2b1230" opacity=".22" />
    <Disc r={r + 0.6} dy={0.6} fill={wall} />
    <Disc r={r} fill={rim} />
    <Disc r={r - 4.6} fill={wall} />
    <path d={arc(50, 50, r - 2.2, 185, 285)} fill="none" stroke={light} strokeWidth="1.8" strokeLinecap="round" />
  </>
);

/** Two loops, left and right, for a kadai or a copper pan. */
export const Handles = ({ fill, light, y = 50 }: { fill: string; light: string; y?: number }) => {
  const d = `M12 ${y - 11}C-1 ${y - 12} -1 ${y + 12} 12 ${y + 11}M88 ${y - 11}C101 ${y - 12} 101 ${y + 12} 88 ${y + 11}`;
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke="#2b1230" strokeWidth="5" opacity=".18" transform="translate(1 2.4)" />
      <path d={d} stroke={fill} strokeWidth="4.8" />
      <path d={d} stroke={light} strokeWidth="1.3" transform="translate(-.5 -.8)" />
    </g>
  );
};

export const Kadai = () => (
  <>
    <Handles fill="#3d3742" light="#8f8799" />
    <Bowl rim="#5a5362" wall="#29242d" light="#c0b9c8" r={41} />
  </>
);

/** Beaten copper, lined with steel. */
export const Copper = ({ handles = true }: { handles?: boolean }) => (
  <>
    {handles && <Handles fill="#b0672a" light="#f1b67c" />}
    <Bowl rim="#d98444" wall="#8e4a1f" light="#ffd9ad" r={handles ? 41 : 45} />
    <path
      d={[...Array(26).keys()]
        .map(i => {
          const angle = (i / 26) * 360;
          const [dx, dy] = turned([handles ? 38.6 : 42.6, 0], angle);
          return dash(50 + dx, 50 + dy, 2, angle);
        })
        .join('')}
      stroke="#a9602a"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </>
);

/** A small steel bowl on the plate. The food goes in as a disc of 0.84 of its size: see `Gravy`. */
export const Katori = ({ x, y, r, children }: { x: number; y: number; r: number; children?: ReactNode }) => (
  <>
    <circle cx={x + r * 0.09} cy={y + r * 0.16} r={r} fill="#2b1230" opacity=".25" />
    <circle cx={x} cy={y} r={r} fill="#8f98a8" />
    <circle cx={x - r * 0.02} cy={y - r * 0.04} r={r * 0.97} fill="#f7f9fb" />
    <circle cx={x} cy={y} r={r * 0.86} fill="#7f889a" />
    {children}
  </>
);

/** Half a banana leaf: rounded on the left, cut on the right. */
export const BananaLeaf = () => {
  const edge = 'M3 48C3 27 14 13 34 11C56 9 78 10 95 13C97 36 97 64 95 87C76 90 54 91 34 89C14 87 3 72 3 48Z';
  const veins = [16, 27, 38, 49, 60, 71, 82];
  return (
    <>
      <Shadow d={edge} by={2.4} />
      <path d={edge} fill="#2f7a3c" />
      <path d="M3 48C3 27 14 13 34 11C56 9 78 10 95 13C96 26 96.5 38 96.5 49Z" fill="#4d9f4b" />
      <path d="M4 48.5L96.500 49.5" stroke="#b9dd84" strokeWidth="2.6" strokeLinecap="round" />
      <g fill="none" strokeWidth=".9">
        <path d={veins.map(x => `M${x} 48q5 -16 12 -33`).join('')} stroke="#7fc26a" />
        <path d={veins.map(x => `M${x} 50q5 16 12 33`).join('')} stroke="#4f9a4e" />
      </g>
    </>
  );
};

/** A round of banana leaf that lines a steel plate. */
export const LeafLining = () => (
  <>
    <Disc r={38.6} dy={0.6} fill="#2b6d37" />
    <path d={`${arc(50, 50, 38.6, 172, 352)}Z`} fill="#4d9f4b" />
    <path
      d={`${[-28, -17, -6, 5, 16, 27].map(x => `M${50 + x} ${50 - x * 0.14}q3 -13 9 -${29 - Math.abs(x) * 0.5}`).join('')}`}
      fill="none"
      stroke="#7fc26a"
      strokeWidth=".9"
    />
    <path
      d={`${[-28, -17, -6, 5, 16, 27].map(x => `M${50 + x} ${50 - x * 0.14}q5 13 11 ${29 - Math.abs(x) * 0.5}`).join('')}`}
      fill="none"
      stroke="#4f9a4e"
      strokeWidth=".9"
    />
    <path d="M12 55.3L88 44.7" stroke="#b9dd84" strokeWidth="2.2" strokeLinecap="round" />
  </>
);

/** A sheet of yesterday's paper, as at every snack cart. */
export const Newsprint = ({ degrees = -8 }: { degrees?: number }) => (
  <>
    <Shadow d={box(50, 51, 84, 82, degrees, 0.02)} by={2.4} />
    <path d={box(50, 51, 84, 82, degrees, 0.02)} fill="#d8cdb8" />
    <path d={box(49.5, 50.2, 83.5, 81.5, degrees, 0.02)} fill="#f4ecdb" />
    <g transform={`rotate(${degrees} 50 50)`} stroke="#8d8496" strokeLinecap="round">
      <path d="M13 16H48M55 16H86" strokeWidth="3" opacity=".8" />
      <path
        d={[23, 28, 33, 38, 43, 48, 53, 58, 63, 68, 73, 78, 83].map(y => `M13 ${y}H33M38 ${y}H60M65 ${y}H86`).join('')}
        strokeWidth="1.2"
        opacity=".55"
      />
    </g>
  </>
);

/** A clay handi, tilted towards us so that the pile on top shows. `seal` adds the lid and the dough that make it "dum". */
export const Handi = ({ seal = false, children }: { seal?: boolean; children: ReactNode }) => (
  <>
    <ellipse cx="52" cy="92.5" rx="36" ry="5" fill="#2b1230" opacity=".22" />
    {seal && (
      <>
        <ellipse cx="70" cy="25" rx="29" ry="21" fill="#7a3418" transform="rotate(38 70 25)" />
        <ellipse cx="69" cy="24" rx="27.5" ry="19.5" fill="#c9683a" transform="rotate(38 69 24)" />
        <ellipse cx="67" cy="25.5" rx="22" ry="14.5" fill="#a24a23" transform="rotate(38 67 25.5)" />
      </>
    )}
    <path d="M8 45C2 70 20 94 50 94C80 94 98 70 92 45Z" fill="#8d3f1d" />
    <path d="M8 45C2 70 20 92 46 93C70 92 84 72 84 47Z" fill="#b9582b" />
    <path d="M12 54C10 68 20 82 34 87" fill="none" stroke="#e08f5c" strokeWidth="3" strokeLinecap="round" />
    <path
      d={[...Array(13).keys()]
        .map(i => `M${14 + i * 5.5} ${(68 + Math.sin((i / 12) * Math.PI) * 9).toFixed(1)}l2.750 4l2.750 -4`)
        .join('')}
      fill="none"
      stroke="#f6d9a8"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <ellipse cx="50" cy="45" rx="45" ry="17.5" fill="#a24a23" />
    <ellipse cx="49.7" cy="43.8" rx="44.5" ry="16.8" fill="#d67741" />
    <ellipse cx="50" cy="43.5" rx="39.5" ry="13.6" fill="#5a2412" />
    {children}
    {/* The near half of the rim, in front of the food. */}
    <g fill="none" strokeLinecap="round">
      <path d={arc(50, 45, 42.5, 8, 172, 16.5)} stroke="#a24a23" strokeWidth="6" />
      <path d={arc(49.7, 43.8, 42, 4, 176, 15.4)} stroke="#d67741" strokeWidth="5" />
      <path d={arc(49.7, 43, 42, 100, 165, 15.4)} stroke="#f2ab7c" strokeWidth="1.5" />
      {seal && (
        <>
          <path
            d={`${arc(50, 44.5, 42.5, -12, 62, 16)}${arc(50, 44.5, 42.5, 100, 192, 16)}`}
            stroke="#b98d4c"
            strokeWidth="7"
          />
          <path
            d={`${arc(49.8, 43.5, 42.5, -12, 62, 16)}${arc(49.8, 43.5, 42.5, 100, 192, 16)}`}
            stroke="#f8e3b4"
            strokeWidth="5.4"
          />
        </>
      )}
    </g>
  </>
);

/** A board of mango wood. */
export const Board = ({ degrees = 0 }: { degrees?: number }) => (
  <>
    <Shadow d={box(50, 50, 90, 76, degrees, 0.1)} by={2.6} />
    <path d={box(50, 50.8, 90, 76, degrees, 0.1)} fill="#8a5228" />
    <path d={box(50, 49.4, 90, 75, degrees, 0.1)} fill="#c98a4e" />
    <path
      d="M9 24Q40 20 91 25M9 36Q30 40 60 35T91 37M9 50Q50 46 91 51M9 63Q36 67 91 62M9 76Q50 72 91 77"
      transform={`rotate(${degrees} 50 50)`}
      fill="none"
      stroke="#a96c36"
      strokeWidth="1.1"
    />
  </>
);

/** A bowl of dried leaves, stitched with splinters: what chaat comes in. */
export const Pattal = () => {
  const petals = [...Array(9).keys()].map(i => {
    const [dx, dy] = turned([27, 0], i * 40);
    return [50 + dx, 50 + dy, i * 40] as const;
  });
  return (
    <>
      <circle cx="51.4" cy="53" r="45.5" fill="#2b1230" opacity=".2" />
      {petals.map(([x, y, degrees = 0], i) => (
        <g key={degrees} transform={`rotate(${degrees} ${x} ${y})`}>
          <ellipse
            cx={x}
            cy={y}
            rx="20.5"
            ry="17"
            fill={i % 2 ? '#94803a' : '#ad9850'}
            stroke="#6b5520"
            strokeWidth=".9"
          />
          <path d={`M${x} ${y}H${x + 19}`} stroke="#d9c988" strokeWidth="1" />
        </g>
      ))}
      <Disc r={33.5} fill="#6b5a24" />
    </>
  );
};
