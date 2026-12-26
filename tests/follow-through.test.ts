// "I added the khichdi. You could also try the idli": the khichdi is what goes in, and what the order must hold.
import './helpers/database.ts';
import assert from 'node:assert/strict';
import { suite, test } from 'node:test';

const { misstatesOrder } = await import('../src/genie/gaps.ts');
const { claimsOfAdding, dishesItSaid, meantToAdd, saidAnotherDish } = await import('../src/genie/follow-through.ts');

const KHICHDI = { id: 'D1', name: 'Millet Khichdi', price: 322, restaurant: 'Spice House 94' };
const IDLI = { id: 'D2', name: 'Idli Sambar (Large)', price: 272, restaurant: 'Dosa Darbar 58' };
const IDLI_ELSEWHERE = { id: 'D3', name: 'Idli Sambar (Large)', price: 272, restaurant: 'Tiffin Co 5' };
const RASMALAI = { id: 'D4', name: 'Rasmalai (Large)', price: 148, restaurant: 'Green Cafe 103' };
const DISHES = [IDLI, KHICHDI, IDLI_ELSEWHERE, RASMALAI];
const ids = (reply: string) => dishesItSaid(reply, DISHES).map(({ id }) => id);

suite('the dish that a reply says it added', () => {
  test('is not the alternative beside it', () => {
    // Both are real replies from 26 December, in which the alternative was ordered.
    assert.deepEqual(
      ids(
        'I’ve added the Millet Khichdi from Spice House 94 to your cart and previewed the order. As an alternative, you could try the Idli Sambar (Large) from Dosa Darbar 58.',
      ),
      ['D1'],
    );
    assert.deepEqual(
      ids('If you’d like something else, try the Idli Sambar (Large).\n\nI’ve added the **Millet Khichdi**.'),
      ['D1'],
    );
    assert.deepEqual(ids('I added the Millet Khichdi, or you could try the Idli Sambar (Large).'), ['D1']);
  });
  test('is found by its restaurant when others share the name', () => {
    assert.deepEqual(ids('I’ve added Idli Sambar (Large) from Tiffin Co 5 (₹272).'), ['D3']);
    assert.deepEqual(ids('I’ve added Idli Sambar (Large) from Dosa Darbar 58 (₹272).'), ['D2']);
  });
  test('is found without its size, and with special spaces', () => {
    assert.deepEqual(ids('I added the Rasmalai.'), ['D4']);
    assert.deepEqual(ids('I added the Millet\u202fKhichdi.'), ['D1']);
  });
  test('is the new one after a swap', () => {
    // Real replies: the first one ordered the lemon rice again.
    const both = [...DISHES, { id: 'D5', name: 'Lemon Rice', price: 272, restaurant: 'Chaat Hub 1' }];
    for (const text of [
      'I’ve swapped the Lemon Rice for Millet Khichdi from Spice House 94 (₹322). Let me preview the order.',
      'I replaced the Lemon Rice with the Millet Khichdi.',
      'I’ve swapped to the fastest option: **Millet Khichdi** (₹322). This is now in your cart.',
      'I’ve added the Millet Khichdi, replacing the Lemon Rice.',
    ])
      assert.deepEqual(
        dishesItSaid(text, both).map(({ id }) => id),
        ['D1'],
        text,
      );
  });
  test('is never what the cart holds already, unless it says so', () => {
    const text = 'Idli Sambar (Large) from Dosa Darbar 58 is ₹272. The Millet Khichdi is milder.';
    assert.deepEqual(
      dishesItSaid(text, DISHES, [{ dish_id: 'D2' }]).map(({ id }) => id),
      ['D1'],
    );
  });
  test('may be several', () => assert.deepEqual(ids('I added the Millet Khichdi and the Rasmalai.'), ['D1', 'D4']));
  test('is the first one when it only names its choice', () =>
    assert.deepEqual(ids('Millet Khichdi, ₹322. Idli Sambar (Large) is good too.'), ['D1']));
});

suite('what counts as saying it', () => {
  test('claims', () => {
    for (const text of ['I’ve added the idli.', 'I have added two idlis for you.', 'मैंने इडली जोड़ दी है।'])
      assert.equal(claimsOfAdding(text).length, 1, text);
  });
  test('no claims', () => {
    for (const text of [
      'Nothing is added yet.',
      'I haven’t added the idli.',
      'How about adding the idli?',
      'Let me know which one you’d like, and I’ll add it to your cart.',
      'You added the idli yourself.',
      'If you’d like, I can have it added.',
    ])
      assert.deepEqual(claimsOfAdding(text), [], text);
  });
  test('an offer adds nothing', () => {
    assert.ok(!meantToAdd('How about adding the Idli Sambar?', 'I am hungry'));
    assert.ok(!meantToAdd('Let me know which one you’d like, and I’ll add it.', 'something light'));
    assert.ok(meantToAdd('I’ve added the Idli Sambar. It has no peanut.', 'something light'), 'a "no" elsewhere');
  });
});

test('another number or total than the order has', () => {
  const wrong = (reply: string, total: number, ...quantities: number[]) => misstatesOrder(reply, total, quantities);
  assert.ok(wrong('Your cart now has 2 dosas (₹544).', 272, 1));
  assert.ok(wrong('Masala Dosa (Large) – now 2 pieces.', 272, 1));
  assert.ok(wrong('The total is ₹544.', 272, 1));
  assert.ok(!wrong('Your cart now has 2 dosas, total ₹544.', 544, 2));
  assert.ok(!wrong('Your cart now has 3 dishes.', 900, 1, 2));
  assert.ok(!wrong('It should be there in 20 minutes from now.', 272, 1));
  assert.ok(!wrong('It is now 20 minutes away.', 272, 1));
});

test('another dish than the order holds', async () => {
  const other = (reply: string, ...order: string[]) => saidAnotherDish(reply, order);
  assert.ok(await other('I’ve added the Medu Vada. You could also try the Rasmalai.', 'Rasmalai (Large)'));
  assert.ok(await other('I’ve added the Medu Vada and the Rasmalai.', 'Rasmalai (Large)'));
  assert.ok(!(await other('I’ve added the Rasmalai. You could also try the Medu Vada.', 'Rasmalai (Large)')));
  assert.ok(!(await other('I added the Mysore Masala Dosa.', 'Mysore Masala Dosa (Regular)')), 'not "masala dosa"');
  assert.ok(await other('I swapped the Rasmalai for the Medu Vada.', 'Rasmalai (Large)'));
  assert.ok(!(await other('I swapped the Rasmalai for the Medu Vada.', 'Medu Vada')));
  assert.ok(await other('Now your cart has the Rasmalai and the Medu Vada.', 'Medu Vada'), 'one of them is gone');
  assert.ok(await other('Adding the Rasmalai for you.', 'Medu Vada'));
  assert.ok(!(await other('Your cart now has the Medu Vada.', 'Medu Vada')));
  assert.ok(!(await other('Medu Vada is ₹341.', 'Rasmalai (Large)')), 'says nothing about adding');
});
