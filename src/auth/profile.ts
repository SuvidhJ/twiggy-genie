// Saves and reads a person's profile. Their one cart is made with it, so a person who can shop always has a cart.
import { type Queryable, db, transaction } from '../db.ts';
import type { Profile } from './profile-input.ts';

const COLUMNS = [
  'diet',
  'allergens',
  'unverified_allergens',
  'budget',
  'city',
  'area',
  'address',
  'lat',
  'lng',
] as const;

/** The form shows every allergen the user avoids, so what is saved replaces the ones Genie heard in chat too. */
export async function saveProfile(userId: string, profile: Profile, on?: Queryable): Promise<void> {
  if (!on) return transaction(tx => saveProfile(userId, profile, tx));
  await on.query(
    `insert into profiles (user_id, ${COLUMNS.join(', ')}) values ($1, ${COLUMNS.map((_, i) => `$${i + 2}`).join(', ')})
    on conflict (user_id) do update set chat_allergens = '{}', ${COLUMNS.map(name => `${name} = excluded.${name}`).join(', ')}`,
    [userId, ...COLUMNS.map(name => profile[name])],
  );
  await on.query('insert into carts (user_id) values ($1) on conflict (user_id) do nothing', [userId]);
}

/** For the user's own profile page, or null when they have not filled it in. */
export async function readOwnProfile(userId: string) {
  const [profile] = await db.query(
    `select diet, allergens, chat_allergens, unverified_allergens, budget, city, area, address from profiles where user_id = $1`,
    [userId],
  );
  return profile ?? null;
}
