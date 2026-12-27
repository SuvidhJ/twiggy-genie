// What a model made up must not reach the user, and what is true must come through unchanged.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type UIMessageChunk, simulateReadableStream } from 'ai';
import { KnownPrices, onlyTrue } from '../src/genie/truth-filter.ts';

/** The text that is left, sent a few letters at a time as a model does. */
async function left(
  text: string,
  {
    hasOrder = false,
    end = 'text-end',
    notAdded = null as 'held' | 'refused' | null,
    chosen = undefined as number | undefined,
  } = {},
) {
  const prices = new KnownPrices();
  prices.learn({ price: 280, total: 560 });
  prices.learn({ price: 180 });
  prices.learnFromUser('dinner under 1,500 please');
  const chunks: any[] = [
    { type: 'text-start', id: 't' },
    ...(text.match(/[^]{1,3}/g) ?? []).map(delta => ({ type: 'text-delta', id: 't', delta })),
    end === 'error' ? { type: 'error', errorText: 'network' } : { type: 'text-end', id: 't' },
  ];
  const stream = onlyTrue(simulateReadableStream<UIMessageChunk>({ chunks }), {
    prices,
    hasOrder,
    notAdded: () => notAdded,
    chosenFor: () => chosen,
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
      'You can say yes after the total is confirmed.',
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

  test('an order that nobody placed is not claimed in other words either', async () => {
    for (const text of [
      "I've just ordered Dal Tadka for you.",
      'Ordered one Dal Tadka.',
      'Your food is being prepared.',
      'Maine order kar diya.',
    ])
      assert.equal(await left(text), '[order]', text);
  });

  test('a sentence that breaks off before a tool call is dropped', async () => {
    const say = (id: string, delta: string) => [
      { type: 'text-start', id },
      { type: 'text-delta', id, delta },
      { type: 'text-end', id },
    ];
    const read = async (chunks: any[]) => {
      const stream = onlyTrue(simulateReadableStream<UIMessageChunk>({ chunks }), {
        prices: new KnownPrices(),
        hasOrder: false,
        instead: why => `[${why}]`,
      });
      let out = '';
      for await (const chunk of stream) if (chunk.type === 'text-delta') out += chunk.delta;
      return out;
    };
    const call = { type: 'tool-input-start', toolCallId: 'c', toolName: 'add_to_cart' };
    assert.equal(await read([...say('a', 'Here it is. I’ve added another Mas'), call]), 'Here it is. ');
    assert.equal(await read([...say('a', 'Added another Mas'), ...say('b', 'Masala Dosa, two.')]), 'Masala Dosa, two.');
    assert.equal(await read([...say('a', 'Let me look.'), call]), 'Let me look.');
    assert.equal(await read([...say('a', 'No full stop'), { type: 'finish' }]), 'No full stop');
    const result = {
      type: 'tool-output-available',
      toolCallId: 'c',
      output: { items: [{ dish_id: 'D1', name: 'Masala Dosa', price: 272 }] },
    };
    const end = { type: 'finish' };
    assert.equal(await read([result, ...say('a', 'Here it is. Added another Mas'), end]), 'Here it is. ');
    assert.equal(await read([result, ...say('a', 'Added another Mas'), end]), '[cut]');
    assert.equal(await read([result, ...say('a', 'Added another Mas\n\nTwo dosas.'), end]), 'Two dosas.');
    assert.equal(await read([result, ...say('a', 'One more for me\nDone.'), end]), 'One more for me\nDone.');
    assert.equal(await read([result, ...say('a', 'Added another Masala Dosa'), end]), 'Added another Masala Dosa');
  });

  test('labels promise nothing, so no dish is called safe', async () => {
    assert.equal(
      await left('Here are a few safe options. None are safe for you.'),
      'Here are a few suitable options. None are suitable for you.',
    );
  });

  test('a price is not explained, and nothing is offered that no tool returned', async () => {
    const why = 'The price reflects premium ingredients and the delivery distance. It costs so because it is fresh.';
    assert.equal((await left(`${why} The regular one is ₹180.`)).trim(), '[reason] The regular one is ₹180.');
    assert.equal(
      await left('The ₹280 one is spicy because you asked for it.'),
      'The ₹280 one is spicy because you asked for it.',
    );
    assert.equal(await left('No lemon rice here. You could try curd rice, which is fine.'), 'No lemon rice here. ');
    assert.equal(await left('I can look for a halal\u2011certified restaurant.'), '[price]');
    assert.equal(await left('I can look for other dishes that are listed as halal.'), '[price]');
    assert.equal(
      await left('I cannot tell whether it is halal-certified.'),
      'I cannot tell whether it is halal-certified.',
    );
  });

  test('a sentence is said once', async () => {
    const once = 'Nearby I can offer Grill Co 43 instead.';
    assert.equal(await left(`${once} ${once} Yes?`), `${once} Yes?`);
    assert.equal(await left('One. One.'), 'One. One.', 'short words may come twice');
  });

  test('the question under a preview is asked by the app, never by the model', async () => {
    const question = 'This order is ₹280. Say yes to place it, or tell me what to change.';
    assert.equal((await left(`Dal is added.\n${question}`)).trim(), 'Dal is added.');
    assert.equal((await left(`Dal is added.\n${question}\n${question}`)).trim(), 'Dal is added.');
    assert.equal((await left(`Dal is added. **Say "yes" to place it.**`)).trim(), 'Dal is added.');
    assert.equal((await left('This order is 1 × Dal Tadka, ₹280. Say yes to place it.')).trim(), '[asked]');
    const hindi = 'यह ऑर्डर ₹280 का है। ऑर्डर करने के लिए "हाँ" कहें, या बताएं क्या बदलना है।';
    assert.equal((await left(`दाल जोड़ दी है। ${hindi}`)).trim(), 'दाल जोड़ दी है।');
    for (const text of [
      'This order is ₹280.',
      'This order is ₹280. It arrives in 30 minutes.',
      'This order is ₹280',
      'Say yes to add the raita too.',
      'Your order is not placed yet. Did you say yes to the dal?',
      'यह ऑर्डर ₹280 का है। और कुछ?',
    ])
      assert.equal(await left(text), text);
  });

  test('garbled text is dropped, with the apology for it', async () => {
    const garbled = `Your ${'\u200b'.repeat(120)} Mas  \n\n`;
    const apology = 'Oops, looks like something went wrong. Please try again.';
    assert.equal((await left(garbled + apology)).trim(), 'Please try again.');
    assert.equal((await left(garbled)).trim(), '[cut]');
    const pane = 'Your pane pane — Pane Pane Pane ? (Sorry, ... ) Sorry… ? \n\nOops! Sorry ? ... ... ... \n\n';
    assert.equal((await left(`${pane}It is ₹280.`)).trim(), 'It is ₹280.');
    assert.equal(await left('Dal, dal makhani and more... Tell me!'), 'Dal, dal makhani and more... Tell me!');
    assert.equal(await left('Something went wrong with that search.'), 'Something went wrong with that search.');
    assert.equal(await left('नहीं, क्\u200dष ठीक है।'), 'नहीं, क्\u200dष ठीक है।', 'joiners belong to Hindi');
  });

  test('"cheaper" must be cheaper', async () => {
    const offer = 'If you’d like a cheaper option, try the Rasmalai for ₹280.';
    assert.equal(await left(`Here it is. ${offer}`, { chosen: 180 }), 'Here it is. ');
    assert.equal(await left(offer, { chosen: 560 }), offer);
    assert.equal(await left('A cheaper one is ₹180, not ₹280.', { chosen: 280 }), 'A cheaper one is ₹180, not ₹280.');
    assert.equal(
      await left('I’ve added the cheaper dal (₹180).', { chosen: 180 }),
      'I’ve added the cheaper dal (₹180).',
    );
    assert.equal(await left(offer), offer, 'nothing chosen yet');
    const hyphen = 'If you’d prefer a lower\u2011priced option, the dal is ₹280.';
    assert.equal(await left(`Here it is. ${hyphen}`, { chosen: 180 }), 'Here it is. ');
  });

  test('a dish that waits for the answer about an allergy is not said to be added', async () => {
    const text = 'I’ve added the Lemon Rice to your cart. It is mild.';
    assert.equal(await left(text, { notAdded: 'held' }), 'It is mild.');
    assert.equal(await left('I’ve added the Lemon Rice.', { notAdded: 'held' }), '[held]');
    assert.equal(await left('I’ve added the Lemon Rice.', { notAdded: 'refused' }), '[refused]');
    assert.equal(await left(text), text);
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
