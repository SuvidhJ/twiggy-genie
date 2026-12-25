// Who is shopping: the facts every rule depends on.
import { type Queryable, db } from '../db.ts';
import { Refusal } from './errors.ts';

export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type Shopper = {
  user_id: string;
  diet: Diet;
  /** Saved allergens and the ones named in chat, each once. */
  avoid: string[];
  allergens: string[];
  /** What the user avoids and no label can confirm. Fish is here too: we find it by name only. */
  unverified_allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number | null;
};

export async function loadShopper(userId: string, on: Queryable = db): Promise<Shopper> {
  const [shopper] = await on.query('select * from shoppers where user_id = $1', [userId]);
  if (!shopper) throw new Refusal('PROFILE_MISSING');
  return shopper as Shopper;
}

/** What an assistant may know about the user. The address and map position are left out: no tool needs them. */
export async function getProfile(userId: string) {
  const { diet, allergens, avoid, unverified_allergens, city, budget } = await loadShopper(userId);
  const fromChat = avoid.filter(allergen => !allergens.includes(allergen));
  return {
    diet,
    allergens: avoid,
    ...(fromChat.length && { of_which_named_in_chat: fromChat }),
    ...(unverified_allergens.length && { cannot_check: unverified_allergens }),
    city,
    budget,
  };
}
