// Saves a person's profile. Their one cart is made with it, so a person who can shop always has a cart.
import type { Queryable } from '../db.ts';
import { CITY_CENTRES, type Profile } from './profile-input.ts';

export async function saveProfile(tx: Queryable, userId: string, profile: Profile, address?: string) {
  const { diet, allergens, unverified_allergens, city, budget } = profile;
  const { lat, lng } = CITY_CENTRES[city]!;
  await tx.query(`
    insert into profiles (user_id, diet, allergens, unverified_allergens, city, address, lat, lng, budget)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    on conflict (user_id) do update set diet = excluded.diet, allergens = excluded.allergens,
      unverified_allergens = excluded.unverified_allergens, city = excluded.city, address = excluded.address,
      lat = excluded.lat, lng = excluded.lng, budget = excluded.budget`,
  [userId, diet, allergens, unverified_allergens, city, address?.trim() || `Default address, ${city}`, lat, lng, budget]);
  await tx.query('insert into carts (user_id) values ($1) on conflict (user_id) do nothing', [userId]);
}
