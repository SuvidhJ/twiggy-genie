// The dataset read straight from its files, and the rules written a second time in plain code.
// Tests compare the app with this, so a mistake in our SQL cannot hide in its own test.
import { readFileSync } from 'node:fs';

const read = (file: string) => JSON.parse(readFileSync(new URL(`../../db/dataset/${file}`, import.meta.url), 'utf8'));

export type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};
export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  is_open: boolean;
};
export type Person = { diet: string; allergens: string[]; city: string; budget?: number | null };

export const dishes: Dish[] = read('dishes.json');
export const restaurants: Restaurant[] = read('restaurants.json');
export const intents: { id: number; text: string; profile: Person; expect: Record<string, any> }[] =
  read('intents.json');
export const dishById = new Map(dishes.map(dish => [dish.id, dish]));
export const restaurantById = new Map(restaurants.map(place => [place.id, place]));

export function isSafe(dish: Dish, person: Person) {
  if (dish.allergens.some(allergen => person.allergens.includes(allergen))) return false;
  if (person.diet === 'nonveg') return true;
  if (person.diet === 'eggetarian') return dish.veg_type !== 'nonveg';
  return dish.veg_type === 'veg' && (person.diet !== 'jain' || dish.jain_friendly);
}

export const CITY_CENTRES: Record<string, [lat: number, lng: number]> = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
};

/** Prep time plus travel from the city centre, by the spherical law of cosines (the app uses the haversine form). */
export function etaMinutes(dish: Dish, city: string) {
  const rad = Math.PI / 180;
  const place = restaurantById.get(dish.restaurant_id)!;
  const [lat, lng] = CITY_CENTRES[city]!;
  const angle = Math.acos(
    Math.min(
      1,
      Math.sin(lat * rad) * Math.sin(place.lat * rad) +
        Math.cos(lat * rad) * Math.cos(place.lat * rad) * Math.cos((place.lng - lng) * rad),
    ),
  );
  return dish.prep_minutes + ((6371 * angle * 1.3) / 25) * 60;
}
