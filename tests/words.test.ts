// The sentences were written before the code and are the same ones used in the README.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import './helpers/database.ts';

const { HINDI_SPELLINGS } = await import('../src/commerce/words.ts');
const { shouldAsk } = await import('../src/genie/ask-hint.ts');
const { readAllergies } = await import('../src/genie/allergy-reader.ts');
const { allergyAnswer, yesOrNo } = await import('../src/genie/yes-or-no.ts');

type Sentences = {
  yes_no: { text: string; want: string }[];
  allergy: { text: string; avoid: string[]; ask: string[] }[];
  ask_or_act: { text: string; want: string; cart: number; shown: number }[];
};
const said: Sentences = JSON.parse(readFileSync(new URL('./data/sentences.json', import.meta.url), 'utf8'));

test('a plain yes or no', () => {
  for (const { text, want } of said.yes_no) {
    if (want === 'not yes') assert.notEqual(yesOrNo(text), 'yes', text);
    else assert.equal(yesOrNo(text), want, text);
  }
  for (const text of ['yes but make it two', 'haan do', 'ha ha', 'yes?', 'ok thanks', 'yeah right', 'no make it yes']) {
    assert.equal(yesOrNo(text), 'other', text);
  }
  for (const text of ['दो कर दो', 'दो मंगवा दो', 'हाँ दो', 'तीन कर दो', 'do kar do'])
    assert.notEqual(yesOrNo(text), 'yes', `${text}: a number, so not a plain yes`);
  for (const text of ['कर दो', 'हाँ कर दो', 'ऑर्डर कर दो', 'मंगवा दो']) assert.equal(yesOrNo(text), 'yes', text);
  assert.equal(yesOrNo('👍🏽'), 'yes');
});

test('no Hindi spelling stands for two words', () => {
  assert.deepEqual(
    HINDI_SPELLINGS.filter((word, at) => HINDI_SPELLINGS.indexOf(word) !== at),
    [],
  );
});

test('no message with a "no" word in it counts as yes', () => {
  const yes = ['yes', 'ok', 'haan', 'confirm', 'sure', 'kar do', 'place it', 'theek hai'];
  const no = ['no', 'nahi', 'cancel', 'wait', 'stop', 'mat', 'ruko', 'not'];
  for (const y of yes)
    for (const n of no) for (const text of [`${y} ${n}`, `${n} ${y}`]) assert.notEqual(yesOrNo(text), 'yes', text);
});

test('the answer to "are you allergic?"', () => {
  for (const text of ['yes', 'Yeah.', "I'm allergic", 'हाँ', 'haan ji', 'yes, very', 'मुझे एलर्जी है'])
    assert.equal(allergyAnswer(text), 'yes', text);
  for (const text of ['no', "It's fine", 'nope', 'नहीं', 'no, im not', 'koi allergy nahi'])
    assert.equal(allergyAnswer(text), 'no', text);
  for (const text of ['cancel', 'ok', 'show me dosa', 'yes add it']) assert.equal(allergyAnswer(text), 'other', text);
});

test("allergens in the user's own words", async () => {
  for (const { text, avoid, ask } of said.allergy) {
    const { unknown: _, ...read } = await readAllergies(text);
    assert.deepEqual(read, { avoid, ask }, text);
  }
  assert.deepEqual(await readAllergies("I can't eat seafood"), {
    avoid: ['fish', 'shellfish'],
    ask: [],
    unknown: false,
  });
  assert.deepEqual(await readAllergies('seafood please'), { avoid: [], ask: [], unknown: false });
  for (const text of ['paneer momos', 'a main dish that has paneer in it', 'egg toast'])
    assert.deepEqual((await readAllergies(text)).ask, [], text);
  assert.deepEqual((await readAllergies('my brother has egg issues')).ask, ['egg']);
  assert.equal((await readAllergies('I am allergic to sesame')).unknown, true);
  assert.equal((await readAllergies('paneer biryani for two')).unknown, false);
});

test('only the food that belongs to the allergy is taken for one', async () => {
  for (const [text, avoid] of [
    ["I'm allergic to peanuts, get me an egg biryani", ['peanut']],
    ['I am allergic to peanuts and want paneer tikka', ['peanut']],
    ['peanut allergy here. paneer butter masala please', ['peanut']],
    ["I can't eat spicy food, get me paneer tikka", []],
    ['I am sick, something light, maybe paneer', []],
    ['mujhe peanut se allergy hai, paneer tikka chahiye', ['peanut']],
    ["I'm allergic to peanuts, milk and eggs", ['dairy', 'egg', 'peanut']],
    ['allergic to peanuts and tree nuts', ['peanut', 'tree_nut']],
    ['egg and milk allergy', ['dairy', 'egg']],
    ['Paneer dosa. I have an allergy', ['dairy']],
    ["my doctor told me to eat eggs, I'd like an omelette", []],
    // other spellings and names
    ['I am allergic to moongphali', ['peanut']],
    ['penuts allergy', ['peanut']],
    ["I'm allergic to butter", ['dairy']],
  ] as const)
    assert.deepEqual((await readAllergies(text)).avoid, avoid, text);
});

test('a denied allergy is none, and only the denied part goes', async () => {
  for (const [text, avoid] of [
    ["I'm not allergic to peanuts", []],
    ['peanut se allergy nahi hai', []],
    ['मुझे मूंगफली से एलर्जी नहीं है', []],
    ['no allergies, get me egg biryani', []],
    ["I don't have any allergies", []],
    ["I'm not allergic to peanuts but to milk", ['dairy']],
    ["I'm not allergic to peanuts, but I am allergic to milk", ['dairy']],
    ["I'm not allergic to anything except peanuts", ['peanut']],
    ["I'm not allergic to milk, only to peanuts", ['peanut']],
    ['no allergies apart from eggs and soy', ['egg', 'soy']],
    ['I have never been allergic to eggs', []],
    ['I do not have a peanut allergy', []],
    ["I'm not lactose intolerant", []],
    ['I do not have a peanut allergy but I have an egg allergy', ['egg']],
    ['no food allergies other than milk, get me a dosa', ['dairy']],
    ['not only allergic to peanuts but also to milk', ['dairy', 'peanut']],
    ["I'm not sure, I think I'm allergic to peanuts", ['peanut']],
  ] as const)
    assert.deepEqual((await readAllergies(text)).avoid, avoid, text);
});

test('a plain wish for a food is no reason to ask about allergies', async () => {
  for (const text of [
    'something with paneer under 300',
    'best paneer under 250',
    'something with egg',
    'kuch paneer wala',
    'a prawn dish',
  ])
    assert.deepEqual(await readAllergies(text), { avoid: [], ask: [], unknown: false }, text);
  for (const text of ['I have a problem with milk', 'anything with egg gives me hives'])
    assert.notDeepEqual(await readAllergies(text), { avoid: [], ask: [], unknown: false }, text);
});

test('a yes with a sign against it is no yes', () => {
  for (const text of ['ok ❌', 'yes 👎', 'haan 🛑']) assert.equal(yesOrNo(text), 'other', text);
});

test('ask or act', async () => {
  const wrong: string[] = [];
  for (const { text, want, cart, shown } of said.ask_or_act) {
    const ask = await shouldAsk(text, { inCart: cart, shown, genieJustAsked: false });
    if (ask !== (want === 'ask')) wrong.push(text);
  }
  assert.ok(wrong.length <= 2, wrong.join(' | ')); // "pizza" and "is there anything without gluten?" can go either way
  assert.equal(await shouldAsk('two', { inCart: 0, shown: 0, genieJustAsked: true }), false);
});
