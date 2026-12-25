import './helpers/database.ts';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { CITY_CENTRES, dishById, isSafe, restaurantById } from './helpers/dataset.ts';
import { makePerson } from './helpers/people.ts';

let answer = '';
let asked = 0;
const weather = createServer((_, response) => {
  asked++;
  response.end(answer);
}).listen(0);
after(() => weather.close());
process.env.WEATHER_URL = `http://127.0.0.1:${(weather.address() as any).port}`;
const { ideasFor, moodFor } = await import('../src/genie/ideas.ts');
const NOON = new Date('2026-12-26T07:00:00Z'); // 12:30 in India

test('without weather, the time of day decides; it is not asked again for two minutes', async () => {
  answer = 'not json';
  const person = await makePerson({ diet: 'veg' });
  assert.equal((await ideasFor(person, NOON)).why, 'Lunch time.');
  await ideasFor(person, NOON);
  assert.equal(asked, 1);
});

test('three different dishes that this person may have, in every city', async () => {
  for (const city of Object.keys(CITY_CENTRES)) {
    for (const diet of ['veg', 'jain', 'eggetarian', 'nonveg']) {
      const profile = { diet, allergens: ['peanut', 'gluten'], city, budget: 400 };
      const { dishes } = await ideasFor(await makePerson(profile), NOON);
      assert.equal(dishes.length, 3, `${city} ${diet}`);
      for (const { id } of dishes) {
        const dish = dishById.get(id)!;
        const place = restaurantById.get(dish.restaurant_id)!;
        assert.ok(isSafe(dish, profile) && dish.price <= 400 && place.is_open && place.city === city, id);
      }
      assert.equal(new Set(dishes.map(dish => dish.name.split(' (')[0])).size, 3);
    }
  }
});

test('rain wins over heat, heat over the clock', () => {
  assert.match(moodFor(13, { temp: 36, rain: true }, 'Mumbai').why, /raining/);
  assert.deepEqual(moodFor(13, { temp: 36, rain: false }, 'Mumbai').spice, [0, 2]);
  assert.match(moodFor(13, { temp: 12, rain: false }, 'Delhi').why, /12°C in Delhi. Something hot/);
  assert.match(moodFor(8, { temp: 24, rain: false }, 'Pune').why, /Good morning. It's 24°C in Pune/);
});
