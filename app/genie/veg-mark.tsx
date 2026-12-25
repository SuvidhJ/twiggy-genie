const NAMES: Record<string, string> = { veg: 'Vegetarian', egg: 'Contains egg', nonveg: 'Non-vegetarian' };

/** The mark on Indian food packs: a dot in a square for vegetarian, a triangle otherwise. */
export const VegMark = ({ type }: { type: string }) => (
  <svg className={`veg-mark ${type}`} viewBox="0 0 16 16" role="img" aria-label={NAMES[type]}>
    <rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    {type === 'veg' ? (
      <circle cx="8" cy="8" r="3.6" fill="currentColor" />
    ) : (
      <path d="M8 4.2 12 11.6H4Z" fill="currentColor" />
    )}
  </svg>
);
