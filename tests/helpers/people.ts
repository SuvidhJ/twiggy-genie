import { randomUUID } from 'node:crypto';
import { owner } from './database.ts';
import { CITY_CENTRES, type Person } from './dataset.ts';

/** A new user with this profile and an empty cart. Returns the user id. */
export async function makePerson(person: Partial<Person> = {}) {
  const { diet = 'nonveg', allergens = [], city = 'Bengaluru', budget = null } = person;
  const id = `person_${randomUUID()}`;
  const [lat, lng] = CITY_CENTRES[city]!;
  await owner.query('insert into users (id, name, email, "emailVerified") values ($1, $1, $1, false)', [id]);
  await owner.query(
    `insert into profiles (user_id, diet, allergens, city, address, lat, lng, budget)
    values ($1, $2, $3, $4, 'Home', $5, $6, $7)`,
    [id, diet, allergens, city, lat, lng, budget],
  );
  await owner.query('insert into carts (user_id) values ($1)', [id]);
  return id;
}
