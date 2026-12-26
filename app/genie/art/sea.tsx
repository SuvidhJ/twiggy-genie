// Fish, prawns and a crab. They are drawn whole, because that is what people know them by.
import { Put, type Tones } from './food.tsx';
import { arc, dot, each, scatter, smooth, type Point } from './draw.ts';

const PRAWN: Tones = { shade: '#c4431c', fill: '#ff8a52', light: '#ffd9bd' };

/** Points along the curl of a prawn: `aside` is 1 on its back and -1 on its belly. */
const curl = (t: number, aside: number): Point => {
  const angle = ((-200 + t * 262) * Math.PI) / 180;
  const half = 4.3 - t * 2.5 - (t < 0.1 ? (0.1 - t) * 18 : 0);
  const far = 7.6 + aside * half;
  return [far * Math.cos(angle), far * Math.sin(angle) * 0.92];
};
const STEPS = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1];
const PRAWN_BODY = smooth([...STEPS.map(t => curl(t, 1)), ...STEPS.toReversed().map(t => curl(t, -1))]);
const PRAWN_BANDS = [0.24, 0.38, 0.52, 0.66, 0.8]
  .map(t => {
    const [[ax, ay], [bx, by], [cx, cy]] = [curl(t, 0.95), curl(t + 0.07, 0), curl(t, -0.95)];
    return `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${bx.toFixed(1)} ${by.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
  })
  .join('');

/** A shelled prawn, about 24 across, with its tail on. */
export const Prawn = ({ x, y, turn = 0, s = 1 }: { x: number; y: number; turn?: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <path d={PRAWN_BODY} fill="#2b1230" opacity=".3" transform="translate(1 1.800)" />
    <path
      d="M3 6C-1 5 -4 8 -5 12C-1 12 2 10 3.500 7.500C2 11 3 14 5 16C7 12 7 8 4.500 5.500Z"
      fill="#d8341a"
      stroke="#9e2412"
      strokeWidth=".6"
    />
    <path d={PRAWN_BODY} fill={PRAWN.fill} stroke={PRAWN.shade} strokeWidth="1" />
    <path d={PRAWN_BANDS} fill="none" stroke={PRAWN.shade} strokeWidth="1.100" strokeLinecap="round" />
    <path
      d={arc(0, 0, 10, -165, 20, 9)}
      fill="none"
      stroke={PRAWN.light}
      strokeWidth="1.700"
      strokeLinecap="round"
      strokeDasharray="3.600 1.400"
    />
  </g>
);

const FISH = 'M-37 1C-30 -13 -8 -19 10 -11C17 -8 22 -4 25 -2L25 5C21 7 16 11 8 14C-10 20 -30 14 -37 1Z';
/** A whole fish in a crust of masala, cut three times on the side so that the spice gets in. */
export const FriedFish = ({ x, y, turn = 0, s = 1 }: { x: number; y: number; turn?: number; s?: number }) => (
  <Put x={x} y={y} turn={turn} s={s}>
    <path d={`${FISH}M22 1L42 -14C38 -4 38 7 42 18Z`} fill="#2b1230" opacity=".3" transform="translate(1 3)" />
    <path d="M20 1L43 -14C38 -4 38 7 43 18Z" fill="#8a3411" />
    <path d="M27 0L40 -10M28 2L39 0M27 4L40 13" stroke="#d9803a" strokeWidth="1.400" strokeLinecap="round" />
    <path d="M-12 -13C-6 -24 10 -21 14 -9ZM-6 14C-4 22 4 22 8 13Z" fill="#8a3411" />
    <path d="M-7 -15L-4 -19M-1 -15L2 -19M5 -14L8 -17" stroke="#d9803a" strokeWidth="1.300" strokeLinecap="round" />
    <path d={FISH} fill="#a4430f" />
    <path d="M-37 0C-30 -13 -8 -19 10 -11C17 -8 22 -4 25 -1C20 3 10 9 -4 10C-20 11 -32 7 -37 0Z" fill="#e07a25" />
    <path d="M-20 -9C-10 -14 4 -13 12 -8C4 -9 -8 -9 -20 -5Z" fill="#ffb95e" />
    <path
      d={each(scatter(24, -2, 0, 24, 11, 5), ([px, py], i) => dot(px, py, i % 3 ? 0.7 : 1.2))}
      fill="#7a2a0c"
      opacity=".75"
    />
    <path d={each(scatter(13, -2, -3, 22, 8, 9), ([px, py]) => dot(px, py, 0.7))} fill="#ffd08a" />
    <path
      d="M-9 -10C-5 -4 -5 4 -8 10M2 -11C6 -5 6 3 3 10M13 -7C15 -3 15 2 13 7"
      fill="none"
      stroke="#6d240a"
      strokeWidth="2.400"
      strokeLinecap="round"
    />
    <path
      d="M-8 -9C-4.500 -4 -4.500 3 -7 8.500M3 -10C7 -5 7 2 4 8.500"
      fill="none"
      stroke="#fbe0b8"
      strokeWidth=".8"
      strokeLinecap="round"
    />
    <path d="M-21 -9C-17 -4 -17 5 -21 10" fill="none" stroke="#7d300d" strokeWidth="1.600" strokeLinecap="round" />
    <circle cx="-28" cy="-3" r="2.700" fill="#fff3d9" />
    <circle cx="-28" cy="-3" r="1.500" fill="#2b1230" />
    <path d="M-36 2q3 1 6 0" stroke="#6d240a" strokeWidth="1.200" strokeLinecap="round" fill="none" />
  </Put>
);

const LEGS = 'M16 3Q28 -5 38 3L42 11M16 7Q28 3 35 12L37 20M14 10Q24 11 28 20L28 28';
const CLAW =
  'M23 -30C17 -27 14 -18 19 -13C25 -9 34 -13 36 -21C37 -28 34 -35 29 -38C30 -33 29 -29 26 -26C26 -28 25 -30 23 -30Z';
const both = (d: string, props: Record<string, string>) => (
  <>
    <path d={d} {...props} />
    <path d={d} {...props} transform="scale(-1 1)" />
  </>
);
/** A crab from above, about 84 wide, claws up. */
export const Crab = ({ x, y, turn = 0, s = 1 }: { x: number; y: number; turn?: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`} strokeLinecap="round" strokeLinejoin="round">
    {both(LEGS, { fill: 'none', stroke: '#8f1d10', strokeWidth: '4.600' })}
    {both(LEGS, { fill: 'none', stroke: '#ef5a2a', strokeWidth: '2.800' })}
    {both('M15 -6Q26 -8 23 -17', { fill: 'none', stroke: '#8f1d10', strokeWidth: '7' })}
    {both('M15 -6Q26 -8 23 -17', { fill: 'none', stroke: '#ef5a2a', strokeWidth: '4.800' })}
    {both(CLAW, { fill: '#e8481f', stroke: '#8f1d10', strokeWidth: '1.400' })}
    {both('M20 -23C18 -20 18 -17 20 -15.500', { fill: 'none', stroke: '#ffb48a', strokeWidth: '1.800' })}
    <path
      d="M-23 1C-24 -11 -12 -15 0 -15C12 -15 24 -11 23 1C21 12 10 17 0 17C-10 17 -21 12 -23 1Z"
      fill="#2b1230"
      opacity=".3"
      transform="translate(1 2.500)"
    />
    <path d="M-23 1C-24 -11 -12 -15 0 -15C12 -15 24 -11 23 1C21 12 10 17 0 17C-10 17 -21 12 -23 1Z" fill="#9f2413" />
    <path d="M-22 -1C-22 -11 -12 -15 0 -15C12 -15 22 -11 22 -1C20 8 10 12 0 12C-10 12 -20 8 -22 -1Z" fill="#ef5a2a" />
    <path d="M-16 -7C-12 -11 -5 -12 2 -12" fill="none" stroke="#ffc09a" strokeWidth="2.600" />
    <path d="M-10 3Q-5 -1 -4 5M10 3Q5 -1 4 5M-3 -4Q0 -6 3 -4" fill="none" stroke="#a62a14" strokeWidth="1.600" />
    <path
      d={each(
        [
          [-14, 1],
          [14, 1],
          [-8, -5],
          [9, -5],
          [0, 8],
          [-15, -3],
          [16, -4],
        ],
        ([px, py]) => dot(px, py, 1.1),
      )}
      fill="#ffb48a"
    />
    <path d="M-6 -14V-18M6 -14V-18" stroke="#9f2413" strokeWidth="2" />
    <path d={dot(-6, -18.5, 2.3) + dot(6, -18.5, 2.3)} fill="#2b1230" />
    <path d={dot(-6.7, -19.2, 0.7) + dot(5.3, -19.2, 0.7)} fill="#fff" />
  </g>
);
