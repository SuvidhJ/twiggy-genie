// One set of line icons, 24 x 24, drawn in the text colour. Decoration only: a word always stands beside them, or on
// the button as its label.
const PATHS = {
  bag: 'M5 8h14l-1 12.5H6L5 8Zm3.5 0V7a3.5 3.5 0 0 1 7 0v1',
  bike: 'M6 20.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm12 0a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM6 17l3.5-6.5h5L18 17M14.5 10.5 13 6h3M9.5 10.5 8 8H5.5',
  chat: 'M4 5.5h16v11H11l-4.5 4v-4H4v-11ZM8 9.5h8M8 12.7h5',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2',
  close: 'm6.5 6.5 11 11m0-11-11 11',
  friends:
    'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11Zm-6 8.5c0-3.4 2.6-5.5 6-5.5s6 2.1 6 5.5M16 11a2.8 2.8 0 0 0 0-5.6M17.5 14.3c2.1.6 3.5 2.4 3.5 5.2',
  home: 'm3.5 11.5 8.5-7.5 8.5 7.5M6 9.5v10h12v-10M10 19.5v-5h4v5',
  mic: 'M12 14.5a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
  new: 'M12 5v14M5 12h14',
  pin: 'M12 21c4.2-4.6 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2.3 6.4 6.5 11Zm0-8.7a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z',
  plug: 'M9 3.5v5M15 3.5v5M6.5 8.5h11V12a5.5 5.5 0 0 1-11 0V8.5ZM12 17.5V21',
  receipt: 'M6 3.5h12v17l-2.4-1.6-1.8 1.6-1.8-1.6-1.8 1.6-1.8-1.6L6 20.5v-17ZM9.5 8.5h5M9.5 12h5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.8-1.7L20.5 20.5',
  send: 'M12 19.5v-15M5.5 11 12 4.5 18.5 11',
  shield: 'M12 3 5 5.5V11c0 4.6 3 8.3 7 10 4-1.7 7-5.4 7-10V5.5L12 3Zm-3.2 9 2.3 2.3 4.2-4.5',
  sound: 'M4.5 9.5v5h3.3l4.2 3.7V5.8L7.8 9.5H4.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11',
  stop: 'M7.5 7.5h9v9h-9Z',
  user: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  utensils: 'M7 3.5v17M4.5 3.5v4.7a2.5 2.5 0 0 0 5 0V3.5M17 20.5v-7M17 13.5c-2 0-3-1.7-3-4.7s1.3-5.3 3-5.3v10Z',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

/** How hot a dish is, as chillies. The words are for screen readers and for a pointer that rests on them. */
export function Spice({ level }: { level: number }) {
  const words = level ? `Spice ${level} of 5` : 'Not spicy';
  return (
    <span className="spice" role="img" aria-label={words} title={words}>
      {level ? (
        Array.from({ length: level }, (_, i) => (
          <svg key={i} viewBox="0 0 12 16" aria-hidden="true">
            <path d="M6.5 4.5c3 .4 4 2.7 3.2 5.2C8.7 12.8 5.3 15 1.5 15.2c2.3-1.7 2.7-3.7 2.5-6C3.9 6.7 4.5 4.7 6.5 4.5Z" />
            <path className="stalk" d="M6.5 4.7C6.3 3 7 1.7 8.7 1" />
          </svg>
        ))
      ) : (
        <span aria-hidden="true">Mild</span>
      )}
    </span>
  );
}
