import assert from 'node:assert/strict';
import { test } from 'node:test';
import { owner } from './helpers/database.ts';
import { dishById, etaMinutes } from './helpers/dataset.ts';
import { makePerson } from './helpers/people.ts';

const { addDish, avoidAllergen, setQuantity, viewCart } = await import('../src/commerce/cart.ts');
const { cancelOrder, placeOrder, previewOrder, speedUpOrder, trackOrder } = await import('../src/commerce/order.ts');
const { orderHistory } = await import('../src/commerce/history.ts');

const price = (id: string) => dishById.get(id)!.price;
const ordersOf = async (id: string) =>
  (await owner.query('select id, total from orders where user_id = $1', [id])).rows;
const withCart = async (dish = 'D0001', quantity = 1) => {
  const id = await makePerson();
  await addDish(id, { dish_id: dish, quantity });
  return id;
};
const makeOlder = (orderId: string, minutes: number) =>
  owner.query('update orders set placed_at = placed_at - make_interval(mins => $2) where id = $1', [orderId, minutes]);

test('preview, yes, order: with the right total and arrival time, and an empty cart after', async () => {
  const id = await withCart('D0001', 2);
  const preview = await previewOrder(id);
  assert.equal(preview.status, 'NOT_PLACED');
  assert.equal(preview.total, price('D0001') * 2);
  assert.ok(Math.abs(preview.eta_minutes - etaMinutes(dishById.get('D0001')!, 'Bengaluru')) <= 0.6);
  assert.deepEqual(await ordersOf(id), []);

  const order = await placeOrder(id, preview.confirmation_id);
  assert.equal(order.status, 'PLACED');
  assert.deepEqual(await ordersOf(id), [{ id: order.order_id, total: preview.total }]);
  assert.deepEqual((await viewCart(id)).items, []);
  assert.equal((await trackOrder(id)).order_id, order.order_id);
});

test('no order without a valid confirmation id', async () => {
  const id = await withCart();
  const stranger = await withCart();
  const theirs = await previewOrder(stranger);
  for (const bad of ['', 'yes', 'cnf_made-up', theirs.confirmation_id])
    await assert.rejects(placeOrder(id, bad), { code: 'INVALID_CONFIRMATION' });
  assert.deepEqual(await ordersOf(id), []);
  await assert.rejects(previewOrder(await makePerson()), { code: 'CART_EMPTY' });
});

test('an expired id is refused', async () => {
  const id = await withCart();
  const { confirmation_id } = await previewOrder(id);
  await owner.query("update previews set expires_at = now() - interval '1 second' where user_id = $1", [id]);
  await assert.rejects(placeOrder(id, confirmation_id), { code: 'CONFIRMATION_EXPIRED' });
});

test('the same id orders once; a repeat names the first order', async () => {
  const id = await withCart();
  const { confirmation_id } = await previewOrder(id);
  const { order_id } = await placeOrder(id, confirmation_id);
  await addDish(id, { dish_id: 'D0001' });
  const repeat = await placeOrder(id, confirmation_id).catch(error => error);
  assert.deepEqual([repeat.code, repeat.details.order_id], ['ALREADY_USED', order_id]);
  assert.equal((await ordersOf(id)).length, 1);
});

test('any change after the preview needs a new preview', async () => {
  const changes: [string, (id: string) => Promise<unknown>][] = [
    ['more', id => addDish(id, { dish_id: 'D0001' })],
    ['another dish', id => addDish(id, { dish_id: 'D0013' })],
    ['address', id => owner.query("update profiles set address = 'Elsewhere' where user_id = $1", [id])],
  ];
  for (const [name, change] of changes) {
    const id = await withCart();
    const { confirmation_id } = await previewOrder(id);
    await change(id);
    await assert.rejects(placeOrder(id, confirmation_id), { code: 'CART_CHANGED' }, name);
    assert.deepEqual(await ordersOf(id), [], name);
  }
});

test('the rules are checked again at the last moment', async () => {
  const allergic = await withCart('D0010');
  const first = await previewOrder(allergic);
  await avoidAllergen(allergic, 'peanut');
  await assert.rejects(placeOrder(allergic, first.confirmation_id), { code: 'ALLERGEN_BLOCKED' });
  await assert.rejects(previewOrder(allergic), { code: 'ALLERGEN_BLOCKED' });

  const vegetarian = await withCart('D0002');
  const second = await previewOrder(vegetarian);
  await owner.query("update profiles set diet = 'veg' where user_id = $1", [vegetarian]);
  await assert.rejects(placeOrder(vegetarian, second.confirmation_id), { code: 'DIET_BLOCKED' });

  const late = await withCart();
  const third = await previewOrder(late);
  await owner.query("update restaurants set is_open = false where id = 'R001'");
  try {
    await assert.rejects(placeOrder(late, third.confirmation_id), { code: 'RESTAURANT_CLOSED' });
  } finally {
    await owner.query("update restaurants set is_open = true where id = 'R001'");
  }
});

test('two previews of one cart cannot make two orders, even after the cart is filled again', async () => {
  const id = await withCart();
  const a = await previewOrder(id);
  const b = await previewOrder(id);
  await placeOrder(id, a.confirmation_id);
  await addDish(id, { dish_id: 'D0001' });
  await assert.rejects(placeOrder(id, b.confirmation_id), { code: 'CONFIRMATION_EXPIRED' });
  assert.equal((await ordersOf(id)).length, 1);
});

test('above ₹2,000 one yes is not enough', async () => {
  const id = await withCart('D0001', 6);
  const preview = await previewOrder(id);
  assert.ok(preview.total > 2000 && preview.needs_second_confirmation);
  assert.match(preview.warnings.join(' '), /above ₹2,000/);
  const askAgain = await placeOrder(id, preview.confirmation_id).catch(error => error);
  assert.equal(askAgain.code, 'SECOND_CONFIRMATION_REQUIRED');
  assert.deepEqual(await ordersOf(id), []);

  // the first yes, repeated, still does not order: it gives a newer second id
  const newer = await placeOrder(id, preview.confirmation_id).catch(error => error);
  assert.equal(newer.code, 'SECOND_CONFIRMATION_REQUIRED');
  await assert.rejects(placeOrder(id, askAgain.details.confirmation_id), { code: 'CONFIRMATION_EXPIRED' });
  assert.equal((await placeOrder(id, newer.details.confirmation_id)).status, 'PLACED');
  assert.equal((await ordersOf(id)).length, 1);
});

test('exactly ₹2,000 needs one yes, ₹2,001 needs two', async () => {
  await owner.query("update dishes set price = 1000 where id = 'D0001'");
  await owner.query("update dishes set price = 1 where id = 'D0004'");
  try {
    const id = await withCart('D0001', 2);
    assert.equal((await placeOrder(id, (await previewOrder(id)).confirmation_id)).status, 'PLACED');
    const over = await withCart('D0001', 2);
    await addDish(over, { dish_id: 'D0004' });
    await assert.rejects(placeOrder(over, (await previewOrder(over)).confirmation_id), {
      code: 'SECOND_CONFIRMATION_REQUIRED',
    });
  } finally {
    await owner.query("update dishes set price = $1 where id = 'D0001'", [price('D0001')]);
    await owner.query("update dishes set price = $1 where id = 'D0004'", [price('D0004')]);
  }
});

test('20 people tapping Confirm 10 times each at the same moment make exactly 20 orders', async () => {
  const people = await Promise.all(Array.from({ length: 20 }, () => withCart()));
  const taps = await Promise.all(
    people.map(async id => {
      const previews = await Promise.all([previewOrder(id), previewOrder(id)]);
      return Array.from(
        { length: 10 },
        (_, i) => () =>
          placeOrder(id, previews[i % 2]!.confirmation_id).then(
            r => r.status,
            e => e.code,
          ),
      );
    }),
  );
  const outcomes = await Promise.all(taps.flat().map(tap => tap()));
  assert.equal(outcomes.filter(outcome => outcome === 'PLACED').length, 20);
  for (const id of people) assert.equal((await ordersOf(id)).length, 1);
});

test('orders belong to one person', async () => {
  const id = await withCart();
  const stranger = await makePerson();
  const { order_id } = await placeOrder(id, (await previewOrder(id)).confirmation_id);
  await assert.rejects(trackOrder(stranger, order_id), { code: 'NOT_FOUND' });
  await assert.rejects(cancelOrder(stranger, order_id), { code: 'NOT_FOUND' });
  assert.deepEqual((await orderHistory(stranger, {})).orders, []);
  assert.equal((await trackOrder(id, order_id)).status, 'PLACED');
});

test('an order moves through its states, and can be cancelled only before cooking starts', async () => {
  const id = await withCart();
  const { order_id } = await placeOrder(id, (await previewOrder(id)).confirmation_id);
  const seen = [(await trackOrder(id)).status];
  for (const minutes of [1, 2, 7]) {
    await makeOlder(order_id, minutes);
    seen.push((await trackOrder(id)).status);
  }
  assert.deepEqual(seen, ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY']);
  await assert.rejects(cancelOrder(id, order_id), { code: 'CANNOT_CANCEL' });
  await makeOlder(order_id, 120);
  assert.deepEqual([(await trackOrder(id)).status, (await trackOrder(id)).minutes_left], ['DELIVERED', 0]);

  const other = await withCart();
  const second = await placeOrder(other, (await previewOrder(other)).confirmation_id);
  assert.equal((await cancelOrder(other, second.order_id)).status, 'CANCELLED');
  const history = await orderHistory(other, {});
  assert.equal(history.orders.length, 1);
  assert.match(history.summary, /past orders, listed under orders, but none is a usual/);
  await assert.rejects(cancelOrder(other, second.order_id), { code: 'CANNOT_CANCEL' });
});

test('speeding up an order that is minutes old lets it arrive a minute from now, not at once', async () => {
  const id = await withCart();
  const { order_id } = await placeOrder(id, (await previewOrder(id)).confirmation_id);
  await makeOlder(order_id, 5);
  const sped = await speedUpOrder(id, order_id);
  assert.notEqual(sped.status, 'DELIVERED');
  await makeOlder(order_id, 2);
  assert.equal((await trackOrder(id)).status, 'DELIVERED');
});

test('"my usual" is the set ordered most often, and says what cannot be ordered today', async () => {
  const id = await makePerson();
  const order = async (...lines: [string, number][]) => {
    for (const [dish_id, quantity] of lines) await addDish(id, { dish_id, quantity });
    return placeOrder(id, (await previewOrder(id)).confirmation_id);
  };
  assert.match((await orderHistory(id, {})).summary, /No past orders yet/);
  await order(['D0010', 1], ['D0001', 2]);
  await order(['D0013', 1]);
  await order(['D0001', 2], ['D0010', 1]);
  await cancelOrder(id, (await order(['D0013', 1])).order_id);
  await cancelOrder(id, (await order(['D0013', 1])).order_id);

  const { usual } = await orderHistory(id, { restaurant: "Chaat Hub's" });
  assert.equal(usual!.times_ordered, 2);
  assert.deepEqual(usual!.items.map(item => `${item.quantity} x ${item.dish_id}`).toSorted(), [
    '1 x D0010',
    '2 x D0001',
  ]);
  await avoidAllergen(id, 'peanut');
  const now = await orderHistory(id, {});
  assert.match(now.summary, /Cannot be ordered now: Lemon Rice/);
  assert.equal(now.usual!.total_today, price('D0001') * 2);
  assert.match((await orderHistory(id, { restaurant: 'Meghana' })).summary, /No restaurant called "Meghana"/);
});

test('removing a dish works even when its restaurant has closed', async () => {
  const id = await withCart();
  await owner.query("update restaurants set is_open = false where id = 'R001'");
  try {
    await setQuantity(id, { dish_id: 'D0001', quantity: 0 });
    assert.deepEqual((await viewCart(id)).items, []);
  } finally {
    await owner.query("update restaurants set is_open = true where id = 'R001'");
  }
});
