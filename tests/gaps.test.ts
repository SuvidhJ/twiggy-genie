// What we cannot give or check has to be said, and must not be made up about ordinary words.
import './helpers/database.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { allergyWithoutLabel, cannotLeaveOut, foodsNotSold, saysItCannot, saysNoTo, saysOnlyNow, wantsItLater } =
  await import('../src/genie/gaps.ts');
const { readQuery } = await import('../src/commerce/read-query.ts');
const { menuVocabulary } = await import('../src/commerce/search.ts');
const { onlyAsksToSee } = await import('../src/genie/follow-through.ts');

test('foods that are on no menu', async () => {
  assert.deepEqual(await foodsNotSold('chicken burger', []), ['burger']);
  assert.deepEqual(await foodsNotSold('I want a burger with fries', []), ['burger', 'fries']);
  assert.deepEqual(await foodsNotSold('two chocolate cakes', []), ['cakes']);
  assert.deepEqual(await foodsNotSold('garlic naan and butter chicken', ['garlic', 'naan']), ['garlic naan']);
  assert.deepEqual(await foodsNotSold('fish and chips', []), ['chips']);
  assert.deepEqual(await foodsNotSold('something filling, maybe sushi rice', ['sushi']), ['sushi']);
  for (const text of ['masala dosa', 'something filling for a rainy evening', 'on second thought idli instead'])
    assert.deepEqual(await foodsNotSold(text, []), [], text);
});

test('words around the food are never a food, also when the whole message was searched', async () => {
  for (const [text, missing] of [
    ['मेरे लिए एक मसाला डोसा', []],
    ['मुझे दो इडली सांभर भेज दो', []],
    ['bhai mere liye ek masala dosa bhej dena yaar', []],
    ['मेरे लिए एक बर्गर', ['बर्गर']],
    ['main dish under 250 rupees that has paneer in it', []],
    ['a starter and a main course for two friends', []],
  ] as const) {
    const { unknown } = readQuery(text, await menuVocabulary());
    assert.deepEqual(await foodsNotSold(text, unknown), missing, text);
  }
});

test('an allergy without a label', () => {
  for (const [text, food] of [
    ['I have a sesame allergy. idli please', 'sesame'],
    ["I'm allergic to mustard", 'mustard'],
    ['allergic to sesame seeds, get me rice', 'sesame seeds'],
    ['mujhe til se allergy hai', 'til'],
    ['मुझे तिल से एलर्जी है', 'तिल'],
  ])
    assert.equal(allergyWithoutLabel(text!), food, text);
  for (const text of [
    'I have a peanut allergy',
    'I have no allergies',
    "I'm not allergic to sesame",
    'I have a food allergy',
    'a serious allergy',
    'masala dosa',
  ])
    assert.equal(allergyWithoutLabel(text), null, text);
});

test('every allergy without a label is named, and nothing else in the sentence', () => {
  for (const [text, foods] of [
    ["I'm allergic to peanuts and sesame", 'sesame'],
    ['allergic to milk, mustard and kiwi', 'mustard, kiwi'],
    ["I'm allergic to peanuts and want a dosa", null],
    ["I'm allergic to peanuts, garlic naan please", null],
  ] as const)
    assert.equal(allergyWithoutLabel(text), foods, text);
});

test('only a "no" about the food itself counts', () => {
  assert.ok(saysNoTo('There is no cake here. Try a brownie.', 'cake'));
  assert.ok(!saysNoTo('A brownie, with no peanut listed. Like cake!', 'cake'));
  assert.ok(!saysItCannot('A dosa with no onions.', 'onions'));
  assert.ok(!saysItCannot('Idli, no sesame listed.', 'sesame'));
  for (const text of ["I can't leave out the onions.", 'Onion cannot be left out.', 'We have no label for onion.'])
    assert.ok(saysItCannot(text, 'onions'), text);
});

test('what cannot be left out', async () => {
  assert.deepEqual(await cannotLeaveOut('masala dosa with extra chutney and no onions'), ['onions']);
  assert.deepEqual(await cannotLeaveOut('masala dosa'), []);
});

test('a later time', () => {
  for (const text of [
    'bring me one dal makhani at 8 pm tonight',
    'biryani for tomorrow',
    'dosa at 7:30pm',
    'kal subah idli bhej dena',
    'रात 8 बजे एक बिरयानी',
    'in two hours, a pizza',
    'schedule a dosa',
    'a dosa, deliver by 9',
    'around 9 in the evening',
    'in the evening please, a dosa',
    'by midnight',
    'half past seven',
    'not now, send it at 6',
  ])
    assert.ok(wantsItLater(text), text);
  for (const text of [
    'two dosas',
    'I have not eaten since 2 pm, a dosa',
    'it is 8 pm and I am hungry, dosa',
    'dosa for around 200',
    'around 2 dosas',
    'under 30 minutes',
    'kal wala order',
    'jaldi',
  ])
    assert.ok(!wantsItLater(text), text);
  assert.ok(saysOnlyNow('I cannot schedule it.') && !saysOnlyNow('I added the dosa. It arrives in 30 minutes.'));
});

test('asking to see is not asking to order', () => {
  for (const text of [
    'just tell me which biryanis you have',
    'show me dosas',
    'what desserts are there?',
    'menu dikhao',
    'any good desserts here?',
    'what can I get under 100?',
    'what should we order?',
    'anything with egg in it?',
  ])
    assert.ok(onlyAsksToSee(text), text);
  for (const text of [
    'can you get me two dosas?',
    'is there one that costs less? take that',
    'show me the cheapest dal and order it',
    'a curry which is mild',
    'masala dosa',
    'something spicy',
    'anything with egg',
    'what a day. get me a dosa',
  ])
    assert.ok(!onlyAsksToSee(text), text);
});
