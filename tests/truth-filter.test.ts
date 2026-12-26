// What a model made up must not reach the user, and what is true must come through unchanged.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type UIMessageChunk, simulateReadableStream } from 'ai';
import { KnownPrices, onlyTrue } from '../src/genie/truth-filter.ts';

/** The text that is left, sent a few letters at a time as a model does. */
async function left(text: string, { hasOrder = false, end = 'text-end' } = {}) {
  const prices = new KnownPrices();
  prices.learn({ price: 280, total: 560 });
  prices.learnFromUser('dinner under 1,500 please');
  const chunks: any[] = [
    { type: 'text-start', id: 't' },
    ...(text.match(/[^]{1,3}/g) ?? []).map(delta => ({ type: 'text-delta', id: 't', delta })),
    end === 'error' ? { type: 'error', errorText: 'network' } : { type: 'text-end', id: 't' },
  ];
  const stream = onlyTrue(simulateReadableStream<UIMessageChunk>({ chunks }), {
    prices,
    hasOrder,
    instead: why => `[${why}]`,
  });
  let out = '';
  for await (const chunk of stream) if (chunk.type === 'text-delta') out += chunk.delta;
  return out;
}

describe('the truth filter', () => {
  test('leaves true sentences as they are', async () => {
    for (const text of [
      'I chose Dal Tadka for ₹280. It arrives in 30 minutes.',
      'Rs. 280 each, so ₹840 for three.\nWithin your ₹1,500.',
      'It is ₹280 cheaper.',
      'Three portions would be ₹840.',
      'Your order is not placed yet.',
      'पनीर टिक्का ₹280 का है। और कुछ?',
      'No full stop at the end',
    ])
      assert.equal(await left(text), text);
  });

  test('drops only the sentence with a price nobody gave', async () => {
    assert.equal(await left('Dal Tadka is ₹280. Try Biryani for ₹199. Enjoy!'), 'Dal Tadka is ₹280. Enjoy!');
    assert.equal(await left('Biryani is 199 rupees.'), '[price]');
    assert.equal(await left('Biryani is around ₹\u202f35.'), '[price]', 'with the thin space some models write');
    assert.equal(await left('Dal is ₹280 cheaper than the ₹999 thali.'), '[price]');
  });

  test('drops sums that are wrong', async () => {
    assert.equal(await left('It is ₹70 cheaper.'), '[price]');
    assert.equal(await left('Three portions would be ₹1,120.'), '[price]');
    assert.equal(await left('That comes to ₹1,400.'), '[price]', 'five portions, which nobody spoke of');
  });

  test('an order may be claimed only when there is one', async () => {
    assert.equal(await left('Your order is confirmed! Enjoy your meal.'), '[order]');
    for (const claim of [
      'Placing your order now…',
      "I'll place your order now.",
      'I’ll go ahead and place it.',
      "I'm going to place this for you.",
      'Let me place that order.',
      'I have sent it to the kitchen.',
      'Your order is being placed.',
      'Order placed!',
      'ऑर्डर पुष्टि हो गई है और आपके पते पर भेज दिया गया है। जल्द ही पहुँच जाएगा!',
      'आपका ऑर्डर हो गया है।',
      'Aapka order ho gaya hai.',
      'Your Rasmalai is now placed. It will arrive in 38 minutes. Enjoy!',
    ])
      assert.equal(await left(claim), '[order]', claim);
    for (const honest of [
      'Say yes to place the order.',
      "I'll place it once you say yes.",
      'I can place it when you say yes.',
      'I’ll go ahead and place it once you confirm.',
      'Let me preview the order.',
      'The order comes to ₹280.',
      'यह ऑर्डर ₹280 का है।',
      'अभी ऑर्डर नहीं हुआ है।',
      'ऑर्डर करने के लिए "हाँ" कहें।',
      'I will send you two choices.',
    ])
      assert.equal(await left(honest), honest);
    assert.equal(await left('Your order is on its way.', { hasOrder: true }), 'Your order is on its way.');
  });

  test('words before an error are kept', async () => {
    assert.equal(await left('I found', { end: 'error' }), 'I found');
  });
});
