// Who is shopping: the facts every rule depends on.
import { type Queryable, db } from '../db.ts';
import { Refusal } from './errors.ts';

export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type Shopper = {
  user_id: string;
  diet: Diet;
  /** Saved allergens, ones named in chat, and "fish" if the user listed it. */
  avoid: string[];
  allergens: string[];
  /** Things the user avoids that our menus have no label for. */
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
