import type { Live } from './use-live.ts';

const DIET: Record<string, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Eats everything',
};
/** The data marks dishes Jain-friendly and lists no ingredients, so a person who keeps to that must know. */
export const labelNote = ({ diet, cannot_check }: Pick<Live, 'diet' | 'cannot_check'>) =>
  [
    diet === 'jain' && 'The menu marks these Jain-friendly. It does not list onion or garlic.',
    cannot_check.length > 0 && `No label to check for ${cannot_check.join(', ')}.`,
  ]
    .filter(Boolean)
    .join(' ') || undefined;
/** "Vegetarian, no peanut": what every dish is checked against. */
export const describe = ({ diet, avoid }: Pick<Live, 'diet' | 'avoid'>) =>
  `${DIET[diet]}${avoid.length ? `, no ${avoid.join(', ').replaceAll('_', ' ')}` : ''}`;
