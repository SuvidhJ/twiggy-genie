import { randomUUID } from 'node:crypto';
import { owner } from './database.ts';
import { CITY_CENTRES, type Person } from './dataset.ts';

/** A new user with this profile and an empty cart. Returns the user id. */
export async function makePerson(person: Partial<Person> & { unverified?: string[] } = {}) {
  const { diet = 'nonveg', allergens = [], city = 'Bengaluru', budget = null, unverified = [] } = person;
  const id = `person_${randomUUID()}`, [lat, lng] = CITY_CENTRES[city]!;
  await owner.query('insert into users (id, name, email, "emailVerified") values ($1, $1, $1, false)', [id]);
  await owner.query(`insert into profiles (user_id, diet, allergens, unverified_allergens, city, address, lat, lng, budget)
    values ($1, $2, $3, $4, $5, 'Home', $6, $7, $8)`, [id, diet, allergens, unverified, city, lat, lng, budget]);
  await owner.query('insert into carts (user_id) values ($1)', [id]);
  return id;
}
