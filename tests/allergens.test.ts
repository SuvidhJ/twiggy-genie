// The names people and programs use for an allergy. A name read wrongly switches the protection off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askForToken, caller, newCaller } from './helpers/mcp.ts';

const { readAllergens } = await import('../src/commerce/allergens.ts');

test('an allergen of ours is found however it is written', () => {
  const written: Record<string, string[]> = {
    peanut: ['PEANUTS', 'pea nut', 'ground-nuts', 'penuts', 'peanut allergy', 'allergic to peanuts', 'peanut butter'],
    tree_nut: ['treenut', 'treenuts', 'Tree-Nuts', 'TREE_NUT', 'cashew nuts', 'almonds', 'walnutt', 'pecans'],
    dairy: ['diary', 'milk products', 'lactose intolerant', 'butter', 'cheeses'],
    gluten: ['gluten-free', 'glutten', 'wheat flour', 'celiac disease', 'suji'],
    soy: ['soya beans', 'soy sauce', 'SOY '],
    egg: ['eggs', 'mayo'],
    shellfish: ['shell fish', 'shell-fish', 'shelfish', 'crustaceans', 'crustacean', 'prawns', 'king prawns'],
    fish: ['Fish', 'salmon'],
  };
  for (const [allergen, names] of Object.entries(written))
    for (const name of names) assert.deepEqual(readAllergens(name).known, [allergen], name);
  for (const list of ['peanut;dairy', 'peanut/dairy', 'peanut | dairy', 'peanut & milk', 'peanut and dairy'])
    assert.deepEqual(readAllergens(list), { known: ['peanut', 'dairy'], unknown: [] }, list);
  assert.deepEqual(readAllergens('nuts').known, ['peanut', 'tree_nut'], 'it may mean either');
});

test('what has no label stays "cannot check", and none is none', () => {
  for (const name of ['mustard', 'sesame', 'coconut', 'corn', 'celery', 'mushroom', 'custard', 'nutmeg', 'chicken'])
    assert.deepEqual(readAllergens(name), { known: [], unknown: [name] });
  assert.deepEqual(readAllergens('coconut milk'), { known: ['dairy'], unknown: ['coconut milk'] }, 'both are said');
  for (const none of ['none', '', 'no', 'N/A', ' ; '])
    assert.deepEqual(readAllergens(none), { known: [], unknown: [] });
});

test('a test token never loses a list of allergies that came under another name', async () => {
  const saved = async (profile: object) => {
    const { token } = await (await askForToken({ diet: 'veg', city: 'Pune', ...profile })).json();
    return (await caller(token)('get_profile')).allergens;
  };
  for (const key of ['allergies', 'allergy', 'Allergens', 'food_allergies', 'alergens'])
    assert.deepEqual(await saved({ [key]: ['treenuts'] }), ['tree_nut'], key);
  assert.deepEqual(await saved({ allergens: ['egg'], allergies: 'soy; milk' }), ['dairy', 'egg', 'soy']);
  assert.equal((await askForToken({ diet_type: 'veg', city: 'Pune' })).status, 200);
  assert.equal((await askForToken({ diet: 'veg', city: 'Pune', allergies: [1] })).status, 400);
});

test('a search that names an allergy leaves out what we have a label for', async () => {
  const call = await newCaller({ city: 'Delhi' });
  const { understood_from_text } = await call('search_restaurants', { query: 'allergic to walnuts, something sweet' });
  assert.deepEqual(understood_from_text, { cuisine: 'Desserts', avoid: ['tree_nut'] });
});

test('other names for a quantity are read, and an input that a tool does not have is reported', async () => {
  const call = await newCaller();
  assert.equal((await call('add_to_cart', { dish_id: 'D0001', count: 4 })).items[0].quantity, 4);
  const odd = await call('add_to_cart', { dish_id: 'D0001', topping: 'cheese' });
  assert.deepEqual([odd.items[0].quantity, odd.ignored_inputs], [5, ['topping']]);
  assert.match(odd.note, /Not inputs of this tool, so not used: topping/);
  const refused = await call('get_menu', { restaurant: 'R001' });
  assert.deepEqual([refused.code, refused.ignored_inputs], ['INVALID_INPUT', ['restaurant']]);
  assert.equal((await call('view_cart')).ignored_inputs, undefined);
});

test('too many portions of one dish: the refusal says how many are there and how many still fit', async () => {
  const call = await newCaller();
  await call('add_to_cart', { dish_id: 'D0001', quantity: 40 });
  const refused = await call('add_to_cart', { dish_id: 'D0001', quantity: 20 });
  assert.equal(refused.code, 'INVALID_QUANTITY');
  assert.match(refused.message, /40 of this dish are already in the cart.+At most 10 more can be added/);
  assert.equal((await call('view_cart')).items[0].quantity, 40);
});

test('punctuation around a name does not switch the protection off', () => {
  for (const [name, allergen] of [
    ['egg.', 'egg'],
    ['"egg"', 'egg'],
    ['egg:severe', 'egg'],
    ['soy.', 'soy'],
    ['peanut (severe)', 'peanut'],
    ['egg white', 'egg'],
    ['chestnuts', 'tree_nut'],
    ['crayfish', 'shellfish'],
  ] as const)
    assert.deepEqual(readAllergens(name).known, [allergen], name);
});
