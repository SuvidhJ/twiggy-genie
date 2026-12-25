// First messages to tap. No dish is sold in all six cities, so each city has its own, checked against the menu.
import type { SavedProfile } from '../ui/profile-form.tsx';

const FOR_CITY: Record<string, { order: string; peanut: string }> = {
  Bengaluru: { order: 'Masala dosa for two', peanut: 'Lemon rice please' },
  Mumbai: { order: 'Paneer biryani for two', peanut: 'Lemon rice please' },
  Delhi: { order: 'Chilli paneer for two', peanut: 'Bhel puri please' },
  Hyderabad: { order: 'Paneer biryani for two', peanut: 'Lemon rice please' },
  Chennai: { order: 'Masala dosa for two', peanut: 'Lemon rice please' },
  Pune: { order: 'Chilli paneer for two', peanut: 'Bhel puri please' },
};

export function startersFor({ city, diet, allergens }: SavedProfile, hasOrdered: boolean) {
  const { order, peanut } = FOR_CITY[city]!;
  return [
    ...(hasOrdered ? ['My usual'] : []),
    order,
    // Few Jain dishes are spicy, and in Delhi none.
    diet === 'jain' ? 'Kuch halka, 300 ke andar' : 'Kuch teekha, 300 ke andar, aadhe ghante mein',
    ...(allergens.includes('peanut') ? [peanut] : []),
    'Something nice',
  ];
}
