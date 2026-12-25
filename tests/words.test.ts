// The sentences were written before the code and are the same ones used in the README.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import './helpers/database.ts';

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
  assert.equal(yesOrNo('👍🏽'), 'yes');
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
  assert.equal((await readAllergies('I am allergic to sesame')).unknown, true);
  assert.equal((await readAllergies('paneer biryani for two')).unknown, false);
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
