// npm run eval:answers
// How well the small reader understands what people answer to "Say yes to place it, or tell me what to change."
// It calls the backup model about 60 times, which costs less than a cent. "a|b" means that both are fine.
import { type Item, readAnswer } from '../src/genie/answer-reader.ts';
import { models } from '../src/genie/model.ts';

const one: Item[] = [{ dish_id: 'D0123', name: 'Bhel Puri (Regular)', quantity: 1 }];
const two: Item[] = [{ dish_id: 'D0123', name: 'Bhel Puri (Regular)', quantity: 2 }];
const mix: Item[] = [
  { dish_id: 'D0201', name: 'Dal Makhani', quantity: 1 },
  { dish_id: 'D0202', name: 'Jeera Rice', quantity: 2 },
];
const CASES: [answer: string, expected: string, order?: Item[]][] = [
  ['cool, get it sent', 'agrees'],
  ['ठीक है, भेज दो', 'agrees'],
  ['looks right, send it over', 'agrees'],
  ['ok fine, book it', 'agrees'],
  ['thats the one, send it', 'agrees'],
  ['bas itna hi', 'agrees'],
  ['haan bhej do yaar', 'agrees'],
  ['alright ship it', 'agrees'],
  ['chalo mangwa lo', 'agrees'],
  ['हाँ यही चाहिए', 'agrees'],
  ['भेज दीजिए', 'agrees'],
  ['yep that works for me', 'agrees'],
  ['is it very spicy?', 'asks'],
  ['how long will it take', 'asks'],
  ['kitna time lagega', 'asks'],
  ['does it have egg?', 'asks'],
  ['can it come any faster?', 'asks|other'],
  ['which address is this going to', 'asks'],
  ['yes but make it two', '2'],
  ['do plate kar dijiye na', '2'],
  ['teen plate chahiye, ek nahi', '3'],
  ['make that four, friends are coming', '4'],
  ['तीन कर दीजिए', '3'],
  ['one more please', '2'],
  ['एक और जोड़ दो', '2'],
  ['do nahi, char', '4'],
  ['five instead', '5'],
  ['actually just one is enough', '1', two],
  ['halve it', '1', two],
  ['take one out', '1', two],
  ['two rices are too many, one is fine', '1', mix],
  ['do dal kar do', '2', mix],
  ['drop the rice', 'other', mix],
  ['hold off for a second', 'other'],
  ['mm, let me think about it', 'other'],
  ['not today after all', 'other'],
  ['who told you to order that? get rid of it', 'other'],
  ['रुको ज़रा', 'other'],
  ['अभी नहीं', 'other'],
  ['baad mein', 'other'],
  ['I changed my mind', 'other'],
  ['remove it please', 'other'],
  ['and a jeera rice along with it', 'other'],
  ['ek idli bhi', 'other'],
  ['add two medu vadas', 'other'],
  ['something milder', 'other'],
  ['too expensive', 'other'],
  ['swap it for a dosa', 'other'],
  ['yes, switch', 'other|agrees'],
  ['the second one instead', 'other'],
  ['wait, I am allergic to peanuts', 'other'],
  ['is there one that costs less? take that', 'other'],
  ['idli instead', 'other'],
  ['yes and also one idli', 'other'],
  ['yes but no onions', 'other|asks'],
  ['order it to my office', 'other|agrees'],
];

const { backup } = models();
const times: number[] = [];
const wrong: string[] = [];
await Promise.all(
  CASES.map(async ([text, expected, order = one], at) => {
    await new Promise(resolve => setTimeout(resolve, at * 60));
    const start = Date.now();
    const answer = await readAnswer(text, order, {
      model: backup,
      signal: new AbortController().signal,
      messageMetadata: () => undefined,
      write: () => {},
    });
    times.push(Date.now() - start);
    const got = answer?.kind === 'portions' ? String(answer.quantity) : String(answer?.kind);
    if (!expected.split('|').includes(got)) wrong.push(`${text}: read as ${got}, not ${expected}`);
  }),
);
const median = times.toSorted((a, b) => a - b)[times.length >> 1];
console.log(`${CASES.length - wrong.length} of ${CASES.length} read correctly, median ${median} ms`);
for (const line of wrong) console.log(`- ${line}`);
