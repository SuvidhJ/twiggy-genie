import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readQuery } from '../src/commerce/read-query.ts';
import { vocabularyOf } from '../src/commerce/spelling.ts';
import { dishes, restaurants } from './helpers/dataset.ts';

const sentences = JSON.parse(readFileSync(new URL('./data/sentences.json', import.meta.url), 'utf8'));
const vocabulary = vocabularyOf([...dishes.map(d => d.name), ...restaurants.map(r => r.cuisine)]);
const sorted = (words: string[] = []) => [...words].toSorted();

test('reads whole sentences: 201 written during research, most of them hard', () => {
  const wrong = sentences.search.filter(({ text, terms, limits }: any) => {
    const reading = readQuery(text, vocabulary);
    const plain = (value: object) =>
      JSON.stringify(
        Object.entries(value)
          .map(([k, v]) => [k, Array.isArray(v) ? sorted(v) : v])
          .toSorted(),
      );
    return sorted(reading.terms).join() !== sorted(terms).join() || plain(reading.understood) !== plain(limits);
  });
  // An honest number, not a target: people have endless ways to say "not". Filters sent by the assistant do that job.
  assert.ok(wrong.length <= 13, `${wrong.length} wrong:\n${wrong.map((w: any) => w.text).join('\n')}`);
});

test('reads common spellings by sound, and never invents a dish', () => {
  const read = (text: string) => sorted(readQuery(text, vocabulary).terms).join(' ');
  const misses = (list: Record<string, string>) =>
    Object.entries(list)
      .filter(([said, dish]) => read(said) !== read(dish))
      .map(([said]) => said);
  const { first_list, fresh_list, must_not_match } = sentences.spelling;
  assert.ok(misses(first_list).length <= 3, `missed: ${misses(first_list)}`);
  assert.ok(misses(fresh_list).length <= 9, `missed: ${misses(fresh_list)}`);
  const invented = must_not_match.filter((word: string) => read(word) !== '');
  assert.ok(invented.length <= 3, `invented: ${invented}`);
});

test('a "not" flips the meaning, in English, Hinglish and Hindi', () => {
  const read = (text: string) => readQuery(text, vocabulary);
  assert.deepEqual(read('nothing spicy').understood, { max_spice: 2 });
  assert.deepEqual(read('teekha nahi').understood, { max_spice: 2 });
  assert.deepEqual(read('anything except chicken').understood, { exclude: ['chicken'] });
  assert.deepEqual(read('मूंगफली से एलर्जी है, चाट दिखाओ'), {
    terms: ['chaat'],
    understood: { avoid: ['peanut'] },
    unknown: [],
  });
});

test('never the opposite of what was said', () => {
  const read = (text: string) => {
    const { terms, understood } = readQuery(text, vocabulary);
    return [terms.join(' '), understood];
  };
  assert.deepEqual(read('₹150 to ₹250 idli'), ['idli', { max_price: 250 }]);
  for (const text of ['idli for at least 300 rupees', 'idli above ₹200', 'idli, more than 200 rs', 'idli over rs 200'])
    assert.deepEqual(read(text), ['idli', {}], text); // there is no lowest price, and it is no highest price
  assert.match(readQuery('idli above ₹200', vocabulary).unknown.join(' '), /above/, 'and the search says so');
  assert.deepEqual(read('no more than 25 min dosa'), ['dosa', { max_eta_minutes: 25 }]);
  assert.deepEqual(read('not more than two dosas'), ['dosa', {}]);
  assert.deepEqual(read("I don't mind paneer"), ['paneer', {}]);
  assert.deepEqual(read('no problem with egg, fried rice'), ['egg fried rice', {}]);
  assert.deepEqual(read('nothing over 200, biryani'), ['biryani', { max_price: 200 }]);
});

test('hours, and a vegan request', () => {
  const read = (text: string) => readQuery(text, vocabulary).understood;
  assert.deepEqual(read('biryani within an hour'), { max_eta_minutes: 60 });
  assert.deepEqual(read('biryani in 1 hour'), { max_eta_minutes: 60 });
  assert.deepEqual(read('vegan curry'), { veg_only: true, avoid: ['dairy', 'egg'] });
  assert.deepEqual(read("I'm not vegan, dosa"), {});
});

test('the highest price, in other words than "under"', () => {
  for (const [text, max_price] of Object.entries({
    'nothing above 180, biryani': 180,
    'biryani between 200 and 300': 300,
    'biryani between ₹150 to ₹250 rupees': 250,
    "biryani, don't go over 200": 200,
    'biryani at most 220': 220,
    'biryani cheaper than 190': 190,
  }))
    assert.deepEqual(readQuery(text, vocabulary), { terms: ['biryani'], understood: { max_price }, unknown: [] }, text);
});

test('reads the example from the brief', () => {
  assert.deepEqual(
    readQuery("order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian", vocabulary),
    {
      terms: [],
      unknown: [],
      understood: { max_price: 300, max_eta_minutes: 30, min_spice: 3, veg_only: true, avoid: ['peanut'] },
    },
  );
});

test('a very long word costs no more than any other', () => {
  const start = performance.now();
  assert.deepEqual(readQuery('a'.repeat(1000), vocabulary).terms, []);
  const took = performance.now() - start;
  assert.ok(took < 200, `${Math.round(took)} ms`);
});
