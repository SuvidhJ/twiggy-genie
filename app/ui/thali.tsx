// The picture on the first page: a thali seen from above, on a banana leaf.
const BOWLS = [
  {
    x: 250,
    y: 96,
    food: '#e8a317',
    edge: '#b9780a',
    bits: [
      [-14, -8],
      [10, 6],
      [2, -16],
    ],
    bit: '#7fae3c',
  }, // dal
  {
    x: 368,
    y: 150,
    food: '#d2481f',
    edge: '#9f2f10',
    bits: [
      [-12, 4],
      [12, -8],
      [4, 14],
    ],
    bit: '#fff3d6',
  }, // paneer
  {
    x: 404,
    y: 270,
    food: '#fdfbf4',
    edge: '#d9d2c0',
    bits: [
      [-10, -8],
      [8, 8],
      [12, -10],
    ],
    bit: '#5d9b45',
  }, // raita
  {
    x: 132,
    y: 152,
    food: '#4f7f2a',
    edge: '#33591a',
    bits: [
      [-10, 8],
      [10, -8],
      [6, 12],
    ],
    bit: '#f4e6b5',
  }, // palak
];

export function Thali() {
  return (
    <svg
      viewBox="-12 0 534 474"
      role="img"
      aria-label="A thali with dal, paneer, raita, greens, rice, puris and a gulab jamun"
    >
      <g>
        <path d="M-10 330C60 120 260-10 520 20c-20 230-170 430-420 450C40 472-8 420-10 330Z" fill="#3f8f45" />
        <path d="M-10 330C60 120 260-10 520 20 330 90 130 230 20 440-2 410-9 375-10 330Z" fill="#58a856" />
        <path d="M8 420C130 230 310 90 516 22" fill="none" stroke="#c4e08a" strokeWidth="5" strokeLinecap="round" />
        {[0, 1, 2, 3, 4, 5].map(i => (
          <path
            key={i}
            d={`M${70 + i * 72} ${345 - i * 60}q50 26 92 ${74 - i * 6}`}
            fill="none"
            stroke="#347a3b"
            strokeWidth="2.5"
          />
        ))}
      </g>
      <ellipse cx="272" cy="268" rx="196" ry="192" fill="#24502c" opacity=".45" />
      <circle cx="262" cy="248" r="194" fill="#b9bfca" />
      <circle cx="260" cy="244" r="190" fill="#e9ecf1" />
      <circle cx="260" cy="246" r="170" fill="#cfd4dd" />
      <circle cx="260" cy="250" r="166" fill="#dfe3e9" />
      {BOWLS.map(({ x, y, food, edge, bits, bit }) => (
        <g key={x}>
          <ellipse cx={x + 6} cy={y + 8} rx="50" ry="49" fill="#9aa1ae" />
          <circle cx={x} cy={y} r="49" fill="#f4f6f9" />
          <circle cx={x} cy={y} r="43" fill={edge} />
          <circle cx={x} cy={y + 3} r="40" fill={food} />
          {bits.map(([dx, dy]) => (
            <rect key={dx} x={x + dx! - 6} y={y + dy! - 5} width="13" height="11" rx="3" fill={bit} />
          ))}
        </g>
      ))}
      <path d="M168 300c-4-52 40-86 88-84s86 36 84 82-46 74-90 72-79-30-82-70Z" fill="#d8d2c0" />
      <path d="M170 292c-4-50 40-82 86-80s84 34 82 78-46 70-88 68-77-28-80-66Z" fill="#fffdf6" />
      {[
        [210, 268],
        [236, 300],
        [262, 250],
        [288, 288],
        [304, 262],
        [228, 326],
        [270, 328],
        [252, 276],
      ].map(([x, y]) => (
        <ellipse key={`${x}`} cx={x} cy={y} rx="8" ry="3" fill="#e9e2cd" transform={`rotate(${x! % 70} ${x} ${y})`} />
      ))}
      <path d="M244 236c10-14 30-10 30 4 0 10-12 18-20 24-8-8-18-16-10-28Z" fill="#c61f2c" />
      <g>
        <circle cx="118" cy="286" r="46" fill="#a9661b" />
        <circle cx="114" cy="280" r="46" fill="#e7a945" />
        <circle cx="126" cy="332" r="46" fill="#a9661b" />
        <circle cx="122" cy="326" r="46" fill="#f0b95a" />
        <circle cx="108" cy="314" r="7" fill="#d99531" />
        <circle cx="136" cy="338" r="9" fill="#d99531" />
        <circle cx="134" cy="304" r="5" fill="#d99531" />
      </g>
      <g>
        <circle cx="362" cy="368" r="25" fill="#5a2312" />
        <circle cx="359" cy="364" r="24" fill="#8a3a1c" />
        <circle cx="352" cy="355" r="6" fill="#c6764c" />
        <circle cx="318" cy="394" r="24" fill="#5a2312" />
        <circle cx="315" cy="390" r="23" fill="#93401f" />
        <circle cx="308" cy="382" r="6" fill="#c6764c" />
      </g>
      <path d="M196 388c14-12 34-10 42 4-12 10-34 10-42-4Z" fill="#cfe25a" />
      <path d="M200 388c12-8 26-7 33 3" stroke="#8aa52a" strokeWidth="3" fill="none" />
    </svg>
  );
}
