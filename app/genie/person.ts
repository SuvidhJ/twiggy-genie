import type { Live } from './use-live.ts';

const DIET: Record<string, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Eats everything',
};
/** "Vegetarian, no peanut": what every dish is checked against. */
export const describe = ({ diet, avoid }: Pick<Live, 'diet' | 'avoid'>) =>
  `${DIET[diet]}${avoid.length ? `, no ${avoid.join(', ').replaceAll('_', ' ')}` : ''}`;
