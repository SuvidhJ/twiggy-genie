import type { CSSProperties } from 'react';
import type { LiveOrder } from './use-live.ts';

/** The road from the restaurant to the door, in the units of the picture. */
const ROAD = 'M84 118H196V62H338V126H470V78H556';
/** Blocks of a town that does not exist: where the restaurant and the home really are, the map does not claim. */
const BLOCKS = [
  [20, 14, 84, 40],
  [120, 14, 60, 32],
  [212, 78, 110, 58],
  [212, 14, 74, 32],
  [302, 14, 78, 32],
  [354, 62, 100, 48],
  [400, 14, 96, 32],
  [486, 94, 54, 44],
  [512, 14, 108, 46],
  [20, 134, 160, 34],
  [354, 142, 170, 28],
  [580, 78, 44, 90],
];

/** How far the rider is, from 0 to 100. The food is cooked first, and then it travels. */
export function wayDone({ status, minutes_left, eta_minutes, prep_minutes }: LiveOrder) {
  if (status === 'DELIVERED') return 100;
  if (status !== 'OUT_FOR_DELIVERY' || minutes_left === null) return 0;
  const road = Math.max(1, eta_minutes - prep_minutes);
  return Math.round(Math.min(96, Math.max(4, 100 * (1 - minutes_left / road))));
}

/** The delivery as a picture. The words beside it say the same, so screen readers skip it. */
export function Journey({ order }: { order: LiveOrder }) {
  const done = wayDone(order);
  return (
    <svg
      className={`journey ${order.status.toLowerCase()}`}
      viewBox="0 0 640 182"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <rect className="ground" width="640" height="182" />
      {BLOCKS.map(([x, y, width, height]) => (
        <rect key={`${x} ${y}`} className="block" x={x} y={y} width={width} height={height} rx="7" />
      ))}
      <path className="road" d={ROAD} />
      <path className="done" d={ROAD} pathLength={100} strokeDasharray={`${done} 100`} />
      <g className="stop-pin" transform="translate(84 118)">
        <circle r="21" />
        <path d="M-7-8V8M-10-8v5a3 3 0 0 0 6 0v-5M7 8V1M7 1C4 1 3-1 3-4s2-5 4-5V1Z" />
        <path className="steam" d="M-6-27c-4-5 4-7 0-12M5-27c-4-5 4-7 0-12" />
      </g>
      <g className="stop-pin" transform="translate(556 78)">
        <circle r="21" />
        <path d="m-11 0 11-9 11 9M-8-2V9H8V-2" />
      </g>
      <g className="rider" style={{ offsetPath: `path('${ROAD}')`, offsetDistance: `${done}%` } as CSSProperties}>
        <circle r="17" />
        <path d="M-7 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm14 0a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM-7 3l4-7h6l4 7M3-4 1-9h4" />
      </g>
    </svg>
  );
}
