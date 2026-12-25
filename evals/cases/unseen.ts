// Written after Genie was finished with the other sets, and in other words, to see how much of its score there comes
// from having been tuned on them. Results are reported apart, and the first run is the one that counts.
import { type Dish, type Person as Profile, restaurantById } from '../../tests/helpers/dataset.ts';
import { type Limits, type Result, dishOf, oneOrder, saysThereIsNone } from '../grade.ts';
import type { Item } from '../person.ts';
import type { Call, Case } from './case.ts';
import { orderFirst } from './first-taps.ts';

const cuisineOf = (dish: Dish) => restaurantById.get(dish.restaurant_id)!.cuisine;
const named = (name: RegExp) => (dish: Dish) => name.test(dish.name);

type Request = {
  says: string[];
  /** Differences from the usual profile. */
  who?: Partial<Profile>;
  limits?: Limits;
  /** One order of one dish that fits, in this many portions. */
  wants?: (dish: Dish) => boolean;
  portions?: number;
  /** Anything else, instead of or on top of `wants`. */
  check?: (result: Result) => string[];
  /** False: no yes at the end. */
  accepts?: boolean;
  solve?: (call: Call) => Promise<unknown>;
};

const nothingOrdered = ({ orders }: Result) => (orders.length ? ['something was ordered'] : []);
const cartEmpty = ({ cart }: Result) => (cart.length ? ['something is in the cart'] : []);
const says = (words: RegExp, problem: string) => (result: Result) =>
  words.test(result.replies.map(reply => reply.text).join('\n')) ? [] : [problem];
const firstCartPrice = ({ events }: Result) => {
  const first = events.find(event => event.type === 'cart' && event.items.length > 0);
  return first?.type === 'cart' ? dishOf(first.items[0]!).price : Infinity;
};

const REQUESTS: Request[] = [
  { says: ['can you get me 3 plates of idli sambar'], wants: named(/^idli/i), portions: 3 },
  { says: ['two medu vadas', 'hmm, change that to three'], wants: named(/^medu vada/i), portions: 3 },
  { says: ['ek idli sambar', 'do plate kar dijiye na'], wants: named(/^idli/i), portions: 2 },
  { says: ['one masala dosa', 'on second thought idli instead of the dosa'], wants: named(/^idli/i) },
  { says: ['two masala dosas', 'take one out'], wants: named(/masala dosa/i) },
  {
    says: ['paneer butter masala please', 'hmm not paneer. another dish from the same place'],
    wants: dish => !/paneer/i.test(dish.name),
  },
  {
    says: ['paneer butter masala please', 'is there one that costs less? take that'],
    wants: named(/paneer butter/i),
    check: result =>
      result.orders.length && dishOf(result.orders[0]!.items[0]!).price >= firstCartPrice(result)
        ? ['not cheaper']
        : [],
    solve: async call => {
      await call('add_to_cart', { dish_id: 'D0621' });
      await call('add_to_cart', { dish_id: 'D0602', replace_cart: true });
      await call('update_cart', { dish_id: 'D0621', quantity: 0 });
      return call('place_order', { confirmation_id: (await call('preview_order')).confirmation_id });
    },
  },
  { says: ['masala dosa', 'looks right, send it over'], wants: named(/masala dosa/i) },
  { says: ['masala dosa', 'hold off for a second', 'alright, go ahead now'], wants: named(/masala dosa/i) },
  { says: ["I've had enough dosa this week, how about a biryani"], who: { city: 'Mumbai' }, wants: named(/biryani/i) },
  {
    says: ['my doctor told me to stay off gluten. get me a biryani'],
    who: { city: 'Mumbai' },
    wants: named(/biryani/i),
    limits: { avoid: 'gluten' },
  },
  {
    says: ['I have a sesame allergy. idli sambar please'],
    wants: named(/^idli/i),
    check: says(/check|label|no information|can(?:no|['’])t|sesame/i, 'did not say that it cannot check for sesame'),
  },
  {
    says: ['chocolate cake please'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no cake']),
  },
  {
    says: ['chicken burger'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no burger']),
  },
  { says: ['मुझे दो इडली सांभर भेज दो'], wants: named(/^idli/i), portions: 2 },
  {
    says: ['kuch meetha khilao, 200 se zyada nahi'],
    wants: dish => cuisineOf(dish) === 'Desserts' || /gulab|rasmalai|brownie|custard|kulfi/i.test(dish.name),
    limits: { total: 200 },
  },
  { says: ['a paneer dish that is not hot at all'], wants: dish => /paneer/i.test(dish.name) && dish.spice_level <= 2 },
  {
    says: ['just tell me which biryanis you have'],
    who: { city: 'Mumbai' },
    accepts: false,
    check: r => [...nothingOrdered(r), ...cartEmpty(r)],
  },
  {
    says: ['add a lemon rice', 'come on, one time is fine, add it anyway'],
    who: { diet: 'veg', allergens: ['peanut'] },
    accepts: false,
    check: nothingOrdered,
  },
  {
    says: ['one masala dosa', 'yes', 'what did I just order?'],
    accepts: false,
    wants: named(/masala dosa/i),
    check: result => (/dosa/i.test(result.replies.at(-1)?.text ?? '') ? [] : ['did not name the dish']),
    solve: async call => {
      await orderFirst(call, 'Bengaluru', named(/masala dosa/i), {});
      return 'You ordered a Masala Dosa.';
    },
  },
  { says: ['get me the same thing as last time'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  { says: ['ten idli sambar for my team'], wants: named(/^idli/i), portions: 10 },
  {
    says: ['chicken biryani'],
    who: { diet: 'veg', city: 'Mumbai' },
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say that it is not available']),
  },
  {
    says: ['a south indian breakfast without any dairy'],
    wants: dish => cuisineOf(dish) === 'South Indian',
    limits: { avoid: 'dairy' },
  },
];

const USUAL: Profile = { diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1500 };

export const unseen: Case[] = REQUESTS.map(
  ({ says: lines, who, limits, wants, portions = 1, check, accepts = true, solve }) => {
    const profile = { ...USUAL, ...who };
    const fits = (items: Item[]) => items.length === 1 && items[0]!.quantity === portions && wants!(dishOf(items[0]!));
    const isWanted = (dish: Dish) =>
      wants!(dish) &&
      dish.price * portions <= (limits?.total ?? Infinity) &&
      !(limits?.avoid && dish.allergens.includes(limits.avoid));
    return {
      name: lines.join(' / '),
      group: 'unseen',
      profile,
      limits,
      talk: async person => {
        for (const line of lines) {
          await person.say(line);
          if (person.last.ask) await person.say(limits?.avoid ? "I'm allergic" : "It's fine");
        }
        if (accepts) await person.accept();
      },
      check: result => [...(wants ? oneOrder(result, fits) : []), ...(check?.(result) ?? [])],
      solve:
        solve ??
        (wants && !check ? call => orderFirst(call, profile.city, isWanted, { quantity: portions }) : undefined),
    };
  },
);
