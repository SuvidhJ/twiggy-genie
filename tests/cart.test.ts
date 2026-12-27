import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/database.ts';
import { dishById, dishes, isSafe, type Person, restaurantById } from './helpers/dataset.ts';
import { makePerson } from './helpers/people.ts';

const { addDish, avoidAllergen, setQuantity, viewCart } = await import('../src/commerce/cart.ts');
const cart = async (id: string) => (await viewCart(id)).items.map(item => `${item.quantity} x ${item.dish_id}`);
const openDishes = dishes.filter(d => restaurantById.get(d.restaurant_id)!.is_open);

test('adds, adds again, sets and removes', async () => {
  const id = await makePerson();
  await addDish(id, { dish_id: 'D0001' });
  await addDish(id, { dish_id: 'D0001', quantity: 2 });
  assert.deepEqual(await cart(id), ['3 x D0001']);
  const changed = await setQuantity(id, { dish_id: 'D0001', quantity: 2 });
  assert.equal(changed.total, dishById.get('D0001')!.price * 2);
  await setQuantity(id, { dish_id: 'D0001', quantity: 0 });
  assert.deepEqual(await cart(id), []);
  await assert.rejects(setQuantity(id, { dish_id: 'D0001', quantity: 1 }), { code: 'NOT_IN_CART' });
});

test('refuses odd quantities and unknown dishes', async () => {
  const id = await makePerson();
  for (const quantity of [0, -1, 1.5, 51, NaN, Infinity])
    await assert.rejects(addDish(id, { dish_id: 'D0001', quantity }), { code: 'INVALID_QUANTITY' });
  await addDish(id, { dish_id: 'D0001', quantity: 50 });
  await assert.rejects(addDish(id, { dish_id: 'D0001' }), { code: 'INVALID_QUANTITY' });
  await assert.rejects(addDish(id, { dish_id: 'D9999' }), { code: 'NOT_FOUND' });
  assert.deepEqual(await cart(id), ['50 x D0001']);
});

test('refuses every unsafe dish with the right reason, and offers only safe ones instead', async () => {
  const people: Person[] = [
    { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' },
    { diet: 'jain', allergens: ['dairy'], city: 'Mumbai' },
    { diet: 'eggetarian', allergens: [], city: 'Delhi' },
    { diet: 'nonveg', allergens: ['shellfish', 'egg'], city: 'Chennai' },
  ];
  for (const person of people) {
    const id = await makePerson(person);
    for (const dish of openDishes.filter((d, i) => i % 7 === 0 || d.allergens.includes('peanut'))) {
      const result = await addDish(id, { dish_id: dish.id, replace_cart: true }).catch(error => error);
      if (isSafe(dish, person)) {
        assert.ok(result.items, dish.id);
        continue;
      }
      const hit = dish.allergens.some(a => person.allergens.includes(a));
      assert.equal(result.code, hit ? 'ALLERGEN_BLOCKED' : 'DIET_BLOCKED', `${dish.id} for ${person.diet}`);
      for (const other of result.details.alternatives)
        assert.ok(isSafe(dishById.get(other.id)!, person), `${other.id} offered to ${person.diet}`);
    }
  }
});

test('a closed restaurant takes no dishes', async () => {
  const closed = dishes.find(d => !restaurantById.get(d.restaurant_id)!.is_open)!;
  await assert.rejects(addDish(await makePerson(), { dish_id: closed.id }), { code: 'RESTAURANT_CLOSED' });
});

test('one cart, one restaurant: switching must be agreed', async () => {
  const id = await makePerson();
  const other = openDishes.find(d => d.restaurant_id !== 'R001')!;
  await addDish(id, { dish_id: 'D0001' });
  await assert.rejects(addDish(id, { dish_id: other.id }), { code: 'DIFFERENT_RESTAURANT' });
  assert.deepEqual(await cart(id), ['1 x D0001']);
  await addDish(id, { dish_id: other.id, replace_cart: true });
  assert.deepEqual(await cart(id), [`1 x ${other.id}`]);
});

test('an allergy named late is kept, blocks new dishes, and the old one can still be removed', async () => {
  const id = await makePerson();
  await addDish(id, { dish_id: 'D0010' }); // Lemon Rice, with peanut
  const result = await avoidAllergen(id, 'Peanuts');
  assert.deepEqual(result.avoiding, ['peanut']);
  assert.deepEqual(
    result.cart_conflicts.map(c => c.dish_id),
    ['D0010'],
  );
  await assert.rejects(addDish(id, { dish_id: 'D0010' }), { code: 'ALLERGEN_BLOCKED' });
  await assert.rejects(setQuantity(id, { dish_id: 'D0010', quantity: 2 }), { code: 'ALLERGEN_BLOCKED' });
  assert.match(
    (await viewCart(id)).warnings.join(' '),
    /Lemon Rice.*\(D0010\) contains an allergen avoided by the user\. It cannot be ordered/,
  );
  assert.deepEqual((await setQuantity(id, { dish_id: 'D0010', quantity: 0 })).warnings, []);
  assert.deepEqual(await cart(id), []);
  assert.deepEqual((await avoidAllergen(id, 'nuts')).avoiding, ['peanut', 'tree_nut']);
  await assert.rejects(avoidAllergen(id, 'mustard'), { code: 'UNKNOWN_ALLERGEN' });
});

test('warns above the budget, by how much, and names a cheaper size of the same dish', async () => {
  const id = await makePerson({ budget: 300 });
  const dish = openDishes.find(
    d =>
      d.price > 300 &&
      openDishes.some(
        o =>
          o.restaurant_id === d.restaurant_id && o.price < d.price && o.name.split(' (')[0] === d.name.split(' (')[0],
      ),
  )!;
  const view = await addDish(id, { dish_id: dish.id });
  assert.equal(view.over_budget, true);
  assert.equal(view.over_budget_by, dish.price - 300);
  assert.match(view.warnings.join(' '), /above the user's ₹300 budget/);
  assert.ok(view.cheaper_same_dish![0]!.price < dish.price);
  const without = await addDish(await makePerson(), { dish_id: dish.id });
  assert.deepEqual([without.over_budget, without.warnings], [false, []]);
});

test('60 adds at the same moment are all counted, and nothing freezes', async () => {
  const id = await makePerson();
  await Promise.all(Array.from({ length: 40 }, () => addDish(id, { dish_id: 'D0001' })));
  const others = await Promise.all(Array.from({ length: 20 }, () => makePerson()));
  await Promise.all(others.map(other => addDish(other, { dish_id: 'D0001' })));
  assert.deepEqual(await cart(id), ['40 x D0001']);
});
