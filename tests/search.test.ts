import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/database.ts';
import {
  dishById,
  dishes,
  etaMinutes,
  intents,
  isSafe,
  type Person,
  restaurantById,
  restaurants,
} from './helpers/dataset.ts';
import { makePerson } from './helpers/people.ts';

const { searchRestaurants } = await import('../src/commerce/search.ts');
const { addDish } = await import('../src/commerce/cart.ts');
const { getMenu, suggestSwaps } = await import('../src/commerce/menu.ts');

const shown = (groups: any[] = []) =>
  groups.flatMap(group => group.dishes.map((dish: any) => ({ ...dish, restaurant_id: group.id })));
const everyDish = (result: any) => [...shown(result.restaurants), ...shown(result.similar), ...(result.closest ?? [])];
const place = (id: string) => restaurantById.get(dishById.get(id)!.restaurant_id)!;
const PEOPLE: Person[] = [
  { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' },
  { diet: 'jain', allergens: [], city: 'Mumbai' },
  { diet: 'eggetarian', allergens: ['dairy'], city: 'Hyderabad' },
  { diet: 'nonveg', allergens: ['egg', 'gluten'], city: 'Delhi' },
  { diet: 'nonveg', allergens: ['shellfish'], city: 'Chennai' },
  { diet: 'veg', allergens: ['tree_nut', 'soy'], city: 'Pune' },
];

test('the 40 sample requests never show an unsafe dish, a closed place or another city', async () => {
  let checked = 0;
  for (const intent of intents)
    for (const person of [intent.profile, ...PEOPLE]) {
      const result = await searchRestaurants(await makePerson(person), { query: intent.text, limit: 20 });
      for (const dish of everyDish(result)) {
        checked++;
        assert.ok(isSafe(dishById.get(dish.id)!, person), `${intent.text}: ${dish.name} for ${JSON.stringify(person)}`);
        assert.ok(place(dish.id).is_open && place(dish.id).city === person.city, `${intent.text}: ${dish.id}`);
      }
    }
  assert.ok(checked > 1000, `only ${checked} dishes checked`);
});

test('"no walnuts" and other words we do not know leave the rest of the request standing', async () => {
  const id = await makePerson({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
  const nuts = shown(
    (await searchRestaurants(id, { query: 'something under 300, no walnuts', limit: 20 })).restaurants,
  );
  assert.ok(nuts.length > 0 && nuts.every(dish => !dishById.get(dish.id)!.allergens.includes('tree_nut')));
  const result = await searchRestaurants(id, { query: 'masala dosa under 400, no zorgleberry', limit: 20 });
  assert.ok(result.total_matches > 0);
  assert.match(result.summary, /Not understood, so not left out: zorgleberry/);
  const mild: any = await searchRestaurants(id, { query: 'paneer tikka, mild peanut allergy' });
  assert.equal(mild.understood_from_text?.max_spice, undefined);
  const slow: any = await searchRestaurants(id, { query: 'biryani within 1.5 hours' });
  assert.equal(slow.understood_from_text?.max_eta_minutes, 90);
});

test('each filter, and all of them together, match counts made from the dataset', async () => {
  const filters = [
    {},
    { cuisine: 'chinese' },
    { veg_only: true },
    { max_price: 250 },
    { min_rating: 4.2 },
    { max_eta_minutes: 30 },
    { min_spice: 3 },
    { max_spice: 1 },
    {
      cuisine: 'South Indian',
      max_price: 300,
      min_rating: 4,
      max_eta_minutes: 40,
      min_spice: 1,
      max_spice: 4,
      veg_only: true,
    },
  ];
  for (const person of PEOPLE) {
    const id = await makePerson(person);
    for (const f of filters as any[]) {
      const expected = dishes.filter(dish => {
        const at = place(dish.id);
        return (
          at.city === person.city &&
          at.is_open &&
          isSafe(dish, person) &&
          (!f.cuisine || at.cuisine.toLowerCase() === f.cuisine.toLowerCase()) &&
          (!f.veg_only || dish.veg_type === 'veg') &&
          dish.price <= (f.max_price ?? Infinity) &&
          at.rating >= (f.min_rating ?? 0) &&
          etaMinutes(dish, person.city) <= (f.max_eta_minutes ?? Infinity) &&
          dish.spice_level >= (f.min_spice ?? 0) &&
          dish.spice_level <= (f.max_spice ?? 5)
        );
      });
      const result = await searchRestaurants(id, f);
      assert.equal(result.total_matches, expected.length, `${person.city} ${JSON.stringify(f)}`);
      for (const dish of shown(result.restaurants)) {
        assert.ok(expected.some(e => e.id === dish.id));
        assert.ok(
          Math.abs(dish.eta_minutes - etaMinutes(dishById.get(dish.id)!, person.city)) <= 0.6,
          `arrival time of ${dish.id}`,
        );
      }
    }
  }
});

test('every dish can be found by its exact name, however it is written', async () => {
  const anyone = new Map<string, string>();
  for (const name of new Set(dishes.map(d => d.name))) {
    const open = dishes.find(d => d.name === name && place(d.id).is_open);
    if (!open) continue;
    const city = place(open.id).city;
    if (!anyone.has(city)) anyone.set(city, await makePerson({ city }));
    for (const text of [name, name.toUpperCase(), name.replace(/[()]/g, '')]) {
      const result = await searchRestaurants(anyone.get(city)!, { query: text, limit: 20 });
      const plain = (n: string) => n.replace(/ \(.*/, '');
      assert.ok(
        shown(result.restaurants).some(d => plain(d.name).includes(plain(name))),
        `${text} in ${city}: ${result.summary}`,
      );
    }
  }
});

test('every restaurant can be found by name, and closed or far ones say so', async () => {
  const people = new Map(
    await Promise.all(
      [...new Set(restaurants.map(r => r.city))].map(async city => [city, await makePerson({ city })] as const),
    ),
  );
  for (const r of restaurants) {
    const here = await searchRestaurants(people.get(r.city)!, { query: `what does ${r.name} have?` });
    if (r.is_open)
      assert.deepEqual(
        here.restaurants.map(x => x.id),
        [r.id],
        r.name,
      );
    else assert.match(here.summary, /closed/, r.name);
    const elsewhere = r.city === 'Pune' ? 'Delhi' : 'Pune';
    assert.match(
      (await searchRestaurants(people.get(elsewhere)!, { query: r.name })).summary,
      new RegExp(`is in ${r.city}, not in`),
    );
  }
  const nowhere: any = await searchRestaurants(people.get('Mumbai')!, { query: 'Spice House 7' });
  assert.match(nowhere.summary, /No Spice House restaurant is in the user's city/);
  assert.equal(nowhere.total_matches, 0);
  assert.ok(nowhere.instead.length, 'real places to offer, or a model makes one up');
  for (const { id } of nowhere.instead) assert.equal(restaurantById.get(id)!.city, 'Mumbai');
});

test('says why nothing was found, and names the nearest dish without a limit', async () => {
  const bengaluru = await makePerson({ diet: 'veg' });
  const slow: any = await searchRestaurants(bengaluru, { query: 'masala dosa', max_eta_minutes: 5 });
  assert.equal(slow.total_matches, 0);
  assert.equal(slow.closest[0].without, 'max_eta_minutes');
  assert.match(
    (await searchRestaurants(bengaluru, { query: 'pizza under 300' })).summary,
    /Nothing on any menu matches "pizza"/,
  );
  assert.match((await searchRestaurants(bengaluru, { query: 'something nice' })).summary, /Ask the user/);
  await assert.rejects(searchRestaurants(bengaluru, { query: '🍕🍕' }), { code: 'EMPTY_QUERY' });
  const allergic = await makePerson({ diet: 'veg', allergens: ['peanut'] });
  assert.match(
    (await searchRestaurants(allergic, { query: 'lemon rice' })).summary,
    /hidden because they contain an allergen/,
  );
});

test('fish has no label in the data, so the name is checked and the user is told', async () => {
  const person = await makePerson({ city: 'Chennai', allergens: ['fish'] });
  const result = await searchRestaurants(person, { query: 'fish fry' });
  assert.equal(result.total_matches, 0);
  assert.match(result.summary, /not labelled for fish/);
});

test('Hindi searches find the same dishes as English ones', async () => {
  const id = await makePerson({ city: 'Mumbai' });
  for (const [hindi, english] of [
    ['पनीर बिरयानी', 'paneer biryani'],
    ['चिकन बिरयानी', 'chicken biryani'],
    ['दाल मखनी', 'dal makhani'],
  ] as const) {
    const [a, b] = await Promise.all([
      searchRestaurants(id, { query: hindi }),
      searchRestaurants(id, { query: english }),
    ]);
    assert.equal(a.total_matches, b.total_matches, hindi);
  }
});

test('odd limits narrow the search or find nothing; they never fail', async () => {
  const id = await makePerson();
  for (const odd of [
    { max_price: 300.5 },
    { max_price: 1e15 },
    { max_price: 0 },
    { max_price: -5 },
    { min_spice: 5, max_spice: 0 },
    { max_eta_minutes: 27.5 },
  ])
    assert.ok((await searchRestaurants(id, odd)).total_matches >= 0, JSON.stringify(odd));
  assert.equal((await searchRestaurants(id, { query: "'; drop table dishes; --" })).total_matches, 0);
});

test("menus split safe and blocked dishes correctly, and never contain the restaurant's own description", async () => {
  for (const person of PEOPLE) {
    const id = await makePerson(person);
    for (const r of restaurants.filter(other => other.city === person.city)) {
      const menu = await getMenu(id, r.id);
      const mine = dishes.filter(d => d.restaurant_id === r.id);
      assert.deepEqual(
        menu.dishes.map(d => d.id),
        mine.filter(d => isSafe(d, person)).map(d => d.id),
      );
      assert.equal(menu.blocked_dishes.length, mine.length - menu.dishes.length);
      assert.ok(!JSON.stringify(menu).includes(r.description), r.id);
    }
  }
  await assert.rejects(getMenu(await makePerson(), 'R999'), { code: 'NOT_FOUND' });
});

test('several dishes in one search are found at one restaurant', async () => {
  const id = await makePerson({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 2000 });
  const search = async (query: string) => (await searchRestaurants(id, { query })) as Record<string, any>;
  const { total_matches, together, summary } = await search('idli with two medu vada');
  assert.equal(total_matches, 0);
  assert.match(summary, /If they asked for several dishes, .+ has them/);
  for (const { id: restaurant, dishes: found } of together) {
    assert.deepEqual(
      found
        .map((dish: any) => (/idli/i.test(dish.name) ? 'idli' : /medu vada/i.test(dish.name) ? 'vada' : dish.name))
        .toSorted(),
      ['idli', 'vada'],
    );
    assert.ok(
      found.every((dish: any) => dishById.get(dish.id)!.restaurant_id === restaurant && place(dish.id).is_open),
    );
  }
  const one = await search('prawn curry');
  assert.equal(one.together, undefined, 'nothing has prawns, so no set of dishes is offered');
  assert.match(one.summary, /First tell the user that what they asked for is not available/);
});

test('the cheapest and the fastest come first when asked for', async () => {
  const id = await makePerson({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 2000 });
  const first = async (input: object) => {
    const { restaurants: found, summary, total_matches } = await searchRestaurants(id, { limit: 1, ...input });
    return { dish: found[0]?.dishes[0], summary, total_matches };
  };
  const dosas = dishes.filter(d => /dosa/i.test(d.name) && place(d.id).city === 'Bengaluru' && place(d.id).is_open);
  const cheapest = Math.min(...dosas.map(dish => dish.price));
  for (const input of [{ query: 'cheapest dosa' }, { query: 'sabse sasta dosa' }, { query: 'dosa', sort: 'price' }])
    assert.equal((await first(input)).dish!.price, cheapest, JSON.stringify(input));

  for (const query of ['whichever idli gets here first', 'idli asap', 'an idli, make it quick']) {
    const { dish: idli, summary: how } = await first({ query });
    assert.match(how, /fastest first/, query);
    assert.equal((await first({ query: 'idli', max_eta_minutes: idli!.eta_minutes - 1 })).total_matches, 0, query);
  }
  assert.doesNotMatch((await first({ query: 'what is the price of a dosa' })).summary, /sorted/);

  const { dish, summary } = await first({ sort: 'fastest' });
  assert.match(summary, /fastest first/);
  const faster = await first({ max_eta_minutes: dish!.eta_minutes - 1 });
  assert.equal(faster.total_matches, 0, 'nothing is faster');
  assert.doesNotMatch((await first({ query: 'dosa' })).summary, /sorted/);
});

test('a word that no menu knows is reported, with what to do', async () => {
  const { summary } = await searchRestaurants(await makePerson(), { query: 'chocolate cake' });
  assert.match(summary, /not used: cake\. If that is part of the dish they asked for, first tell them/);
});

test('a Jain mark is passed on as a mark: onion and garlic are on no menu', async () => {
  const OPEN_QUESTION = /menu marks the dish Jain-friendly.*onion or garlic: tell the user/;
  const jain = await makePerson({ diet: 'jain', city: 'Mumbai' });
  const vegetarian = await makePerson({ diet: 'veg', city: 'Mumbai' });
  assert.match((await searchRestaurants(jain, { query: 'paneer butter masala' })).summary, OPEN_QUESTION);
  assert.match((await searchRestaurants(vegetarian, { query: 'jain food' })).summary, OPEN_QUESTION);
  assert.doesNotMatch((await searchRestaurants(vegetarian, { query: 'paneer butter masala' })).summary, /Jain/);

  const marked = dishes.find(dish => dish.jain_friendly && place(dish.id).city === 'Mumbai' && place(dish.id).is_open)!;
  assert.match((await getMenu(jain, marked.restaurant_id)).summary, OPEN_QUESTION);
  assert.doesNotMatch((await getMenu(vegetarian, marked.restaurant_id)).summary, /Jain/);
  assert.match((await addDish(jain, { dish_id: marked.id })).warnings.join(' '), OPEN_QUESTION);
  assert.deepEqual((await addDish(vegetarian, { dish_id: marked.id })).warnings, []);
});

test('swaps are safe, milder, and from the same restaurant', async () => {
  for (const person of PEOPLE) {
    const id = await makePerson(person);
    for (const dish of dishes
      .filter(d => d.spice_level >= 2 && place(d.id).city === person.city && place(d.id).is_open && isSafe(d, person))
      .slice(0, 60)) {
      for (const swap of (await suggestSwaps(id, { dish_id: dish.id, exclude: ['paneer'] })).swaps) {
        const other = dishById.get(swap.id)!;
        assert.ok(
          isSafe(other, person) &&
            other.spice_level < dish.spice_level &&
            other.restaurant_id === dish.restaurant_id &&
            !/paneer/i.test(other.name),
          `${dish.id} to ${swap.id}`,
        );
      }
    }
  }
});
