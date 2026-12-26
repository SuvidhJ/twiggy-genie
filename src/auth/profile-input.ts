// Reads a profile from a form or a test request: generous about spelling, strict about meaning.
import { allergensMeantBy, tidyWord } from '../commerce/allergens.ts';
import type { Diet } from '../commerce/shopper.ts';
import AREAS from './areas.json' with { type: 'json' };

export type Profile = {
  diet: Diet;
  allergens: string[];
  unverified_allergens: string[];
  budget: number | null;
  city: string;
  area: string | null;
  address: string;
  lat: number;
  lng: number;
};

/** Areas with their place on the map (© OpenStreetMap contributors), so that travel time starts from the right spot. */
const areasOf = (city: string): Record<string, number[]> =>
  (AREAS as Record<string, Record<string, number[]>>)[city] ?? {};

/** Without an area, deliveries go to the middle of the city. */
export const CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};
const CITIES = Object.keys(CITY_CENTRES);

const CITY_NAMES = new Map([
  ...CITIES.map(city => [city.toLowerCase(), city] as const),
  ['bangalore', 'Bengaluru'],
  ['bombay', 'Mumbai'],
  ['new delhi', 'Delhi'],
  ['madras', 'Chennai'],
]);
const DIET_NAMES = new Map<string, Diet>([
  ['veg', 'veg'],
  ['vegetarian', 'veg'],
  ['jain', 'jain'],
  ['egg', 'eggetarian'],
  ['eggetarian', 'eggetarian'],
  ['nonveg', 'nonveg'],
  ['non veg', 'nonveg'],
  ['non vegetarian', 'nonveg'],
]);

/** A profile, or a sentence that says what is wrong with it. */
export function readProfile(sent: unknown): Profile | { problem: string } {
  if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return { problem: 'Send a JSON object.' };
  const body = sent as Record<string, unknown>;

  // No diet is refused, not guessed: guessing "veg" for a vegan would be unsafe.
  const diet = typeof body.diet === 'string' ? DIET_NAMES.get(tidyWord(body.diet)) : undefined;
  if (!diet) return { problem: 'diet must be veg, jain, eggetarian or nonveg.' };
  const city = typeof body.city === 'string' ? CITY_NAMES.get(tidyWord(body.city)) : undefined;
  if (!city) return { problem: `city must be one of ${CITIES.join(', ')}.` };
  const listed = readAllergens(body.allergens);
  if (!listed) return { problem: 'allergens must be a short list of words.' };
  const budget = readBudget(body.budget);
  if (budget === undefined) return { problem: 'budget must be a positive number of rupees.' };
  const area = typeof body.area === 'string' && body.area ? body.area : null;
  if (area && !Object.hasOwn(areasOf(city), area))
    return { problem: `area must be one of ${Object.keys(areasOf(city)).join(', ')}.` };
  const address = readAddress(body.address);
  if (address.length > LONGEST_ADDRESS) return { problem: `address must be at most ${LONGEST_ADDRESS} characters.` };

  const [lat, lng] = area
    ? (areasOf(city)[area] as [number, number])
    : [CITY_CENTRES[city]!.lat, CITY_CENTRES[city]!.lng];
  return { diet, ...listed, budget, city, area, address: address || 'Default address', lat, lng };
}

export const LONGEST_ADDRESS = 200;
export const readAddress = (sent: unknown) => (typeof sent === 'string' ? sent.replace(/[\0\s]+/g, ' ').trim() : '');

/** Sorts them into the allergens our dishes are labelled for and the ones we can only warn about. */
function readAllergens(sent: unknown) {
  const list = typeof sent === 'string' ? sent.split(',') : (sent ?? []);
  if (!Array.isArray(list) || list.length > 30) return null;
  if (list.some(word => typeof word !== 'string' || word.length > 40)) return null;
  const known = new Set<string>();
  const unknown = new Set<string>();
  for (const word of list.map(tidyWord)) {
    if (!word || word === 'none') continue;
    const meant = allergensMeantBy(word);
    if (meant) meant.forEach(allergen => known.add(allergen));
    else unknown.add(word);
  }
  return { allergens: [...known].toSorted(), unverified_allergens: [...unknown].toSorted() };
}

/** null for no budget, undefined when it makes no sense. */
function readBudget(sent: unknown): number | null | undefined {
  if (sent === undefined || sent === null || sent === '') return null;
  const amount = typeof sent === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(sent) ? Number(sent) : sent;
  return typeof amount === 'number' && amount >= 1 && amount <= 1_000_000 ? Math.floor(amount) : undefined;
}
