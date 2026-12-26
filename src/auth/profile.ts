// Saves and reads a person's profile. Their one cart is made with it, so a person who can shop always has a cart.
import { AVOIDABLE } from '../commerce/allergens.ts';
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

type Options = {
  on?: Queryable;
  /** The allergens heard in chat that the form showed. One told after the page was opened is kept. */
  seen?: readonly string[];
};

/** The form shows every allergen the user avoids, so what is saved replaces the ones Genie heard in chat too. */
export async function saveProfile(userId: string, profile: Profile, options: Options = {}): Promise<void> {
  const { on, seen = AVOIDABLE } = options;
  if (!on) return transaction(tx => saveProfile(userId, profile, { on: tx, seen }));
  await on.query(
    `insert into profiles (user_id, ${COLUMNS.join(', ')}) values ($1, ${COLUMNS.map((_, i) => `$${i + 3}`).join(', ')})
    on conflict (user_id) do update set ${COLUMNS.map(name => `${name} = excluded.${name}`).join(', ')},
      chat_allergens = array(select unnest(profiles.chat_allergens::text[]) except select unnest($2::text[]))`,
    [userId, seen, ...COLUMNS.map(name => profile[name])],
  );
  await on.query('insert into carts (user_id) values ($1) on conflict (user_id) do nothing', [userId]);
}

/** From the order card. The rest of the profile stays as it is. */
export const saveAddress = (userId: string, address: string) =>
  db.query('update profiles set address = $2 where user_id = $1', [userId, address]);

/** For the user's own profile page, or null when they have not filled it in. */
/** What the restaurants of their city cook: no city has all eight cuisines. */
export async function cuisinesFor(userId: string): Promise<string[]> {
  const rows = await db.query(
    'select distinct cuisine from restaurants where city = (select city from profiles where user_id = $1) order by 1',
    [userId],
  );
  return rows.map(({ cuisine }) => cuisine);
}

export async function readOwnProfile(userId: string) {
  const [profile] = await db.query(
    `select diet, allergens, chat_allergens, unverified_allergens, budget, city, area, address from profiles where user_id = $1`,
    [userId],
  );
  return profile ?? null;
}
