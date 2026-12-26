// A small plate for every dish, drawn like the thali on the first page. The dataset has no photos, and a stock photo
// would promise food that we have not seen.
type Shape = 'dosa' | 'rice' | 'curry' | 'bread' | 'balls' | 'noodles' | 'salad' | 'bun' | 'sweet' | 'grill';

/** Shape, colour of the food, colour of the bits on it. Tried from the top, so "fried rice" comes before "rice". */
const LOOKS: [RegExp, Shape, string, string][] = [
  [/dosa/, 'dosa', '#e3a13c', '#c67c1f'],
  [/lemon rice/, 'rice', '#f6cf45', '#b8462a'],
  [/fried rice/, 'rice', '#d98b3a', '#5d9b45'],
  [/biryani/, 'rice', '#e9a531', '#8a3a1c'],
  [/khichdi|upma/, 'rice', '#ead9a0', '#5d9b45'],
  [/rice/, 'rice', '#fffdf6', '#8f6a3a'],
  [/noodle/, 'noodles', '#e7b04a', '#5d9b45'],
  [/salad|sprouts/, 'salad', '#6fae48', '#d2481f'],
  [/medu vada|idli/, 'balls', '#f3e6c4', '#d9a253'],
  [/pani puri/, 'balls', '#dba049', '#4f7f2a'],
  [/gulab jamun|manchurian/, 'balls', '#8a3a1c', '#c6764c'],
  [/vada pav|pav bhaji|dabeli|roll/, 'bun', '#e0a04a', '#c8502a'],
  [/paratha|bhature/, 'bread', '#e7b25a', '#c98a32'],
  [/custard|rasmalai/, 'sweet', '#fbe7a6', '#d2481f'],
  [/brownie|chikki/, 'grill', '#5a2f1b', '#c99a5b'],
  [/fry|grilled|crab/, 'grill', '#c4682c', '#7c3414'],
  [/bhel/, 'rice', '#e2c27a', '#5d9b45'],
  [/thali/, 'curry', '#d9a02c', '#5d9b45'],
  [/dal/, 'curry', '#8f4a22', '#f4e6b5'],
  [/butter/, 'curry', '#e2702a', '#fff3d6'],
  [/chilli paneer|kung pao/, 'curry', '#a3301a', '#7fae3c'],
  [/paneer|kadai/, 'curry', '#cf5320', '#fff3d6'],
  [/prawn/, 'curry', '#dd7a2b', '#ffc3a0'],
];

const BITS = [
  [22, 27],
  [36, 24],
  [30, 37],
  [41, 35],
  [25, 38],
];

function Food({ shape, food, bit }: { shape: Shape; food: string; bit: string }) {
  switch (shape) {
    case 'dosa':
      return (
        <>
          <path d="M12 40 45 16c4 1 6 5 5 9L19 46c-4 0-7-2-7-6Z" fill={bit} />
          <path d="M12 38 44 15c3 1 5 4 4 7L18 43c-3 0-6-2-6-5Z" fill={food} />
          <circle cx="45" cy="42" r="7" fill="#fff" />
          <circle cx="45" cy="42" r="5.2" fill="#d2481f" />
        </>
      );
    case 'balls':
      return (
        <>
          {[
            [24, 25],
            [40, 27],
            [31, 41],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y! + 1.5} r="9" fill="#00000026" />
              <circle cx={x} cy={y} r="9" fill={food} />
              <circle cx={x! - 2} cy={y! - 2} r="3" fill={bit} />
            </g>
          ))}
        </>
      );
    case 'noodles':
      return (
        <>
          <circle cx="32" cy="32" r="18" fill={food} />
          <g fill="none" stroke="#b9772a" strokeWidth="1.8">
            <path d="M18 28c8-8 20-8 28 0M17 34c10-8 20-8 30 0M20 41c8-7 16-7 24 0" />
          </g>
          <Bits colour={bit} />
        </>
      );
    case 'salad':
      return (
        <>
          <path d="M14 34c2-12 12-18 20-14 10-4 18 6 15 15-1 10-12 14-19 11-9 3-17-3-16-12Z" fill="#3f8f45" />
          <path d="M19 33c2-8 9-12 15-9 7-2 12 4 10 10-1 7-8 9-13 7-6 2-13-2-12-8Z" fill={food} />
          <Bits colour={bit} />
        </>
      );
    case 'bun':
      return (
        <>
          <path d="M14 37h36v4c0 4-3 6-7 6H21c-4 0-7-2-7-6Z" fill={food} />
          <path d="M13 34c6-4 12 4 19 0s12 4 19 0v5H13Z" fill={bit} />
          <path d="M14 33c0-11 8-17 18-17s18 6 18 17Z" fill={food} />
          <path d="M22 24c3-3 7-4 10-4" stroke="#ffffff99" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'bread':
      return (
        <>
          <circle cx="28" cy="34" r="15" fill={bit} />
          <circle cx="27" cy="32" r="15" fill={food} />
          <path d="M20 28l4 3M30 25l3 4M24 38l5 1" stroke={bit} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="44" cy="41" r="8" fill="#fff" />
          <circle cx="44" cy="41" r="6" fill="#b5441d" />
        </>
      );
    case 'grill':
      return (
        <>
          <rect x="16" y="20" width="32" height="13" rx="6" fill={food} />
          <rect x="16" y="35" width="32" height="13" rx="6" fill={food} />
          <path
            d="M23 21l-3 11M32 21l-3 11M41 21l-3 11M23 36l-3 11M32 36l-3 11M41 36l-3 11"
            stroke={bit}
            strokeWidth="2"
          />
        </>
      );
    case 'rice':
      return (
        <>
          <path d="M14 38c0-13 8-21 18-21s18 8 18 21c0 6-8 9-18 9s-18-3-18-9Z" fill="#0000001f" />
          <path d="M15 36c0-12 8-19 17-19s17 7 17 19c0 6-8 8-17 8s-17-2-17-8Z" fill={food} />
          <Bits colour={bit} />
        </>
      );
    default: // a bowl of curry, dal or something sweet
      return (
        <>
          <circle cx="32" cy="32" r="19" fill="#fff" />
          <circle cx="32" cy="33" r="16" fill={food} />
          <Bits colour={bit} />
        </>
      );
  }
}

const Bits = ({ colour }: { colour: string }) =>
  BITS.map(([x, y]) => <rect key={x} x={x! - 2.5} y={y! - 2} width="5.4" height="4.4" rx="1.4" fill={colour} />);

/** Decoration only: the name beside it says what it is. */
export function DishArt({ name }: { name: string }) {
  const plain = name.toLowerCase();
  const [, shape, food, bit] = LOOKS.find(([words]) => words.test(plain)) ?? [null, 'curry', '#b5441d', '#f4e6b5'];
  return (
    <svg className="dish-art" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="33" r="30" fill="#b9bfca" />
      <circle cx="32" cy="31.5" r="30" fill="#e9ecf1" />
      <circle cx="32" cy="32" r="25" fill="#d6dbe3" />
      <Food shape={shape as Shape} food={food} bit={bit} />
    </svg>
  );
}

/** The colour of the tile behind a dish. */
export const tintOf = (_name: string) => 'light-dark(#ffe9b8, #3a2142)';
