// What people type, against counts made from the dataset: filler words, "or", "no", "non veg", and what "best" means.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import './helpers/database.ts';
import { type Dish, dishById, dishes, etaMinutes, restaurantById } from './helpers/dataset.ts';
import { makePerson } from './helpers/people.ts';

const { searchRestaurants } = await import('../src/commerce/search.ts');
const { getMenu, suggestSwaps } = await import('../src/commerce/menu.ts');
const { addDish, setQuantity } = await import('../src/commerce/cart.ts');

type Wanted = {
  text: string;
  /** Any one of these; all words of it. */
  dishes?: string[][];
  without?: string[];
  city?: string;
  max_price?: number;
  max_eta_minutes?: number;
  min_rating?: number;
  min_spice?: number;
  max_spice?: number;
  veg?: true;
  nonveg?: true;
  no_egg?: true;
  sort?: 'cheapest' | 'fastest' | 'rating' | 'restaurant';
};
const requests: Wanted[] = JSON.parse(readFileSync(new URL('./data/requests.json', import.meta.url), 'utf8'));
const place = (dish: { id: string }) => restaurantById.get(dishById.get(dish.id)!.restaurant_id)!;
const wordsOf = (dish: Dish) => `${dish.name} ${place(dish).cuisine}`.toLowerCase().match(/[a-z]+/g)!;

const fits = (dish: Dish, want: Wanted, city: string) =>
  place(dish).city === city &&
  place(dish).is_open &&
  (!want.dishes || want.dishes.some(words => words.every(word => wordsOf(dish).includes(word)))) &&
  !want.without?.some(word => wordsOf(dish).includes(word)) &&
  dish.price <= (want.max_price ?? Infinity) &&
  etaMinutes(dish, city) <= (want.max_eta_minutes ?? Infinity) &&
  place(dish).rating >= (want.min_rating ?? 0) &&
  dish.spice_level >= (want.min_spice ?? 0) &&
  dish.spice_level <= (want.max_spice ?? 5) &&
  (!want.veg || dish.veg_type === 'veg') &&
  (!want.nonveg || dish.veg_type === 'nonveg') &&
  (!want.no_egg || !dish.allergens.includes('egg'));

/** Lower is better. */
const RANK = {
  cheapest: (dish: Dish) => dish.price,
  fastest: (dish: Dish) => Math.round(etaMinutes(dish, place(dish).city)),
  rating: (dish: Dish) => -dish.rating,
  restaurant: (dish: Dish) => -place(dish).rating,
};
const listed = (result: any, field = 'restaurants'): any[] =>
  (result[field] ?? []).flatMap((group: any) => group.dishes);

test('over 100 ways to ask find what the dataset says, in the order asked for', async () => {
  for (const want of requests) {
    const city = want.city ?? 'Mumbai';
    const expected = dishes.filter(dish => fits(dish, want, city));
    const result = await searchRestaurants(await makePerson({ city }), { query: want.text, limit: 20 });
    assert.ok(expected.length > 0, want.text);
    assert.equal(result.total_matches, expected.length, `${want.text}: ${result.summary}`);
    const found = listed(result).map(({ id }) => dishById.get(id)!);
    assert.ok(
      found.every(dish => expected.includes(dish)),
      want.text,
    );
    if (want.sort)
      assert.equal(RANK[want.sort](found[0]!), Math.min(...expected.map(RANK[want.sort])), `${want.text}: order`);
  }
});

test('the best restaurants are several, by restaurant rating, and the sort says which rating it means', async () => {
  const id = await makePerson({ city: 'Pune' });
  const best: any = await searchRestaurants(id, { query: 'dosa', sort: 'best_restaurant', limit: 20 });
  const ratings = best.restaurants.map((group: any) => group.rating);
  assert.deepEqual(
    ratings,
    ratings.toSorted((a: number, b: number) => b - a),
  );
  assert.ok(best.restaurants.every((group: any) => group.dishes.length <= 3));
  assert.match(best.summary, /best rated restaurants first, by restaurant rating/);
  assert.match((await searchRestaurants(id, { query: 'dosa', sort: 'price_high_to_low' })).summary, /Cannot sort by/);
});

test('a "no" that ends at a cuisine still holds for allergens', async () => {
  const id = await makePerson({ city: 'Delhi' });
  const { understood_from_text }: any = await searchRestaurants(id, { query: 'no paneer north indian peanuts' });
  assert.deepEqual(understood_from_text, { avoid: ['peanut'], exclude: ['paneer'] });
});

test('"non veg" for someone whose diet has no meat is answered honestly', async () => {
  for (const diet of ['veg', 'jain', 'eggetarian']) {
    const result = await searchRestaurants(await makePerson({ diet, city: 'Mumbai' }), { query: 'non veg biryani' });
    assert.equal(result.total_matches, 0);
    assert.match(result.summary, new RegExp(`do not fit a ${diet} diet`));
    assert.ok(listed(result, 'instead').every(dish => dish.veg_type !== 'nonveg'));
  }
});

test('what the budget leaves out is said, with a way to have it', async () => {
  const id = await makePerson({ city: 'Mumbai', budget: 200 });
  const some = await searchRestaurants(id, { query: 'mutton biryani', max_price: 500 });
  const all = dishes.filter(d => fits(d, { text: '', dishes: [['mutton', 'biryani']], max_price: 500 }, 'Mumbai'));
  const within = all.filter(dish => dish.price <= 200).length;
  assert.equal(some.total_matches, within);
  assert.ok(listed(some).every(dish => dish.price <= 200));
  assert.match(
    some.summary,
    new RegExp(`${all.length - within} more are left out because they cost more than .+ ₹200`),
  );
  assert.match(some.summary, /\(D\d+\) at .+ only if they agree/);

  const poor = await makePerson({ city: 'Mumbai', budget: 95 });
  const none = await searchRestaurants(poor, { query: 'biryani', max_price: 500 });
  assert.equal(none.total_matches, 0);
  assert.match(none.summary, /^Nothing for "biryani" is within the user's budget of ₹95; \d+ dishes cost more\./);
  assert.ok(listed(none).length && listed(none).every(dish => dish.over_budget));

  const fastest = await searchRestaurants(poor, { query: 'biryani', sort: 'fastest', limit: 3 });
  const biryanis = dishes.filter(dish => fits(dish, { text: '', dishes: [['biryani']] }, 'Mumbai'));
  assert.equal(listed(fastest)[0].eta_minutes, Math.min(...biryanis.map(RANK.fastest)), 'the fastest of all of them');
});

test('"would fit, but closed" counts only dishes that fit every other limit', async () => {
  const id = await makePerson({ city: 'Mumbai' });
  const closed = (await searchRestaurants(id, { query: 'thali' })).hidden.closed;
  assert.ok(closed > 0);
  assert.equal((await searchRestaurants(id, { query: 'thali', max_eta_minutes: 5 })).hidden.closed, 0);
  const poor = await makePerson({ city: 'Mumbai', budget: 95 });
  assert.equal((await searchRestaurants(poor, { query: 'thali' })).hidden.closed, 0);
});

test('a dish that no menu has is never passed off as a match', async () => {
  const id = await makePerson({ city: 'Delhi' });
  const search = (query: string): Promise<any> => searchRestaurants(id, { query });
  const momos = await search('chicken momos');
  assert.equal(momos.total_matches, 0);
  assert.match(momos.summary, /^No menu has "chicken momos"/);
  assert.ok(listed(momos, 'similar').length && listed(momos, 'similar').every(dish => dish.exact_match === false));

  for (const query of ['butter chicken naan', 'butter chicken with naan', 'butter chicken and naan']) {
    const { total_matches, summary } = await search(query);
    assert.equal(total_matches, (await search('butter chicken')).total_matches, query);
    assert.match(summary, /^No menu has "naan": tell the user that first\. \d+ dishes match "butter chicken"/, query);
  }
  assert.match(
    (await search('zorby noodles')).summary,
    /^\d+ dishes match "noodles"\./,
    'only what was really matched',
  );
  const mumbai = await makePerson({ city: 'Mumbai' });
  const { summary, similar }: any = await searchRestaurants(mumbai, { query: 'idli and butter chicken' });
  assert.match(summary, /^This user can have "idli", but not "butter chicken"/);
  assert.match(similar[0].dishes[0].name, /Idli/);
});

test('only what was asked for is an exact match', async () => {
  const id = await makePerson({ city: 'Mumbai' });
  assert.ok(listed(await searchRestaurants(id, { query: 'idli' })).every(dish => dish.exact_match));
  for (const query of ['pizza under 200', 'pizza', 'rogan josh']) {
    const result = await searchRestaurants(id, { query });
    const offered = [...listed(result, 'similar'), ...listed(result, 'instead')];
    assert.ok(offered.length && offered.every(dish => dish.exact_match === false), query);
  }
});

test('the menu of a closed restaurant says first that nothing can be ordered', async () => {
  const closed = [...restaurantById.values()].find(({ is_open }) => !is_open)!;
  const menu = await getMenu(await makePerson({ city: closed.city }), closed.id);
  assert.equal(Object.keys(menu)[0], 'summary');
  assert.match(menu.summary, /is closed now: nothing on this menu can be ordered/);
  assert.match((await getMenu(await makePerson(), 'R001')).summary, /is open\. \d+ of its 25 dishes fit/);
});

test('a swap says how many portions to put back', async () => {
  const id = await makePerson();
  assert.match((await suggestSwaps(id, { dish_id: 'D0001' })).summary, /not in the cart/);
  await addDish(id, { dish_id: 'D0001', quantity: 2 });
  const swap = await suggestSwaps(id, { dish_id: 'D0001' });
  assert.equal(swap.in_cart, 2);
  assert.match(swap.summary, /The cart has 2 of D0001: add 2 of the new dish/);
});

test('the search and the preview show the same arrival time', async () => {
  const { previewOrder } = await import('../src/commerce/order.ts');
  const id = await makePerson({ city: 'Delhi' });
  for (const dish of listed(await searchRestaurants(id, { limit: 20 }))) {
    await addDish(id, { dish_id: dish.id, replace_cart: true });
    assert.equal((await previewOrder(id)).eta_minutes, dish.eta_minutes, dish.id);
    await setQuantity(id, { dish_id: dish.id, quantity: 0 });
  }
});

const contains = (result: any, allergen: string) =>
  ['restaurants', 'similar', 'instead'].some(field =>
    listed(result, field).some(dish => dish.allergens.includes(allergen)),
  );

test('what someone is allergic to is never read as the dish they want', async () => {
  const id = await makePerson({ city: 'Bengaluru' });
  const search = async (query: string): Promise<any> => searchRestaurants(id, { query, limit: 20 });
  for (const [text, ...allergens] of [
    ['I am allergic to penuts', 'peanut'],
    ['penut allergy', 'peanut'],
    ['I have a peenut allergy, something sweet', 'peanut'],
    ['I have a severe nut allergy', 'peanut', 'tree_nut'],
    ['allergic to tree nuts', 'tree_nut'],
    ['allergic to shell fish', 'shellfish'],
    ['allergic to paneer', 'dairy'],
    ['allergic to the butter', 'dairy'],
    ['allergic to peanuts, dairy and soy', 'peanut', 'dairy', 'soy'],
    ['I am allergic to peanuts, milk', 'peanut', 'dairy'],
    ['noodles, I am allergic to diary', 'dairy'],
  ] as const) {
    const result = await search(text);
    assert.ok(result.total_matches > 0, `${text}: ${result.summary}`);
    for (const allergen of allergens) {
      assert.ok(result.filters_applied.avoid.includes(allergen), `${text}: ${allergen} is not avoided`);
      assert.ok(!contains(result, allergen), `${text}: shows ${allergen}`);
    }
  }
  const chicken = await search('I am allergic to chicken');
  assert.ok(listed(chicken).length > 0);
  assert.ok(listed(chicken).every(dish => !dish.name.toLowerCase().includes('chicken')));
  const sesame = await search('I am allergic to sesame, noodles');
  assert.match(sesame.summary, /"no sesame" could not be checked/);
  assert.doesNotMatch(sesame.summary, /on no menu/);
  assert.ok(listed(await search('peanut allergy and want paneer masala')).every(dish => dish.name.includes('Paneer')));
  assert.equal((await search('I am spice intolerant')).filters_applied.max_spice, 2);
});

test('an allergen in the exclude filter is left out, and what cannot be used is said', async () => {
  const id = await makePerson({ city: 'Mumbai' });
  for (const [word, allergen] of [
    ['dairy', 'dairy'],
    ['peanuts', 'peanut'],
    ['nuts', 'tree_nut'],
    ['gluten', 'gluten'],
    ['seafood', 'shellfish'],
  ] as const) {
    const result: any = await searchRestaurants(id, { exclude: [word], limit: 20 });
    assert.ok(result.total_matches > 0 && !contains(result, allergen), word);
  }
  assert.match(
    (await searchRestaurants(id, { exclude: ['coriander'] })).summary,
    /"no coriander" could not be checked/,
  );
});
