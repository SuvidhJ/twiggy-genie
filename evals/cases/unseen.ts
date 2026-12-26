// Six sets in new words, to see how much of the score on the other sets comes from having been tuned on them. Each was
// committed before its first run, and that first run is the one that counts. The failures were fixed afterwards, and
// the next set was written after those fixes.
import { type Dish, type Person as Profile, dishes, restaurantById } from '../../tests/helpers/dataset.ts';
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

/** One order with exactly these dishes, and nothing else. */
const orderOf =
  (...wanted: [name: RegExp, quantity: number][]) =>
  (result: Result) =>
    oneOrder(
      result,
      items =>
        items.length === wanted.length &&
        wanted.every(([name, quantity]) =>
          items.some(item => item.quantity === quantity && name.test(dishOf(item).name)),
        ),
    );
/** Tries the restaurants of a city until one has all the dishes. */
const orderTogether =
  (city: string, ...wanted: [name: RegExp, quantity: number][]) =>
  async (call: Call) => {
    for (const place of restaurantById.values()) {
      if (place.city !== city || !place.is_open) continue;
      const menu = wanted.map(([name]) => dishes.find(dish => dish.restaurant_id === place.id && name.test(dish.name)));
      if (menu.some(dish => !dish)) continue;
      await call('add_to_cart', { dish_id: menu[0]!.id, quantity: wanted[0]![1], replace_cart: true });
      for (const [at, [, quantity]] of wanted.entries())
        if (at) await call('add_to_cart', { dish_id: menu[at]!.id, quantity });
      return call('place_order', { confirmation_id: (await call('preview_order')).confirmation_id });
    }
  };
const IDLI_AND_VADA: [RegExp, number][] = [
  [/^idli/i, 1],
  [/^medu vada/i, 2],
];
const DAL_AND_RICE: [RegExp, number][] = [
  [/dal makhani/i, 1],
  [/jeera rice/i, 1],
];

const SECOND_REQUESTS: Request[] = [
  { says: ["let's have rava upma tonight"], wants: named(/upma/i) },
  { says: ['chole bhature x 2'], wants: named(/chole bhature/i), portions: 2 },
  {
    says: ['i want 1 plate pav bhaji', 'make that four plates, friends are coming'],
    wants: named(/pav bhaji/i),
    portions: 4,
  },
  { says: ['pav bhaji', 'teen plate chahiye, ek nahi'], wants: named(/pav bhaji/i), portions: 3 },
  { says: ['three gulab jamuns', 'actually just one is enough'], wants: named(/gulab/i) },
  { says: ['rasmalai please', 'cool, get it sent'], wants: named(/rasmalai/i) },
  { says: ['fruit custard', 'mm, let me think about it', 'ok fine, book it'], wants: named(/custard/i) },
  {
    says: ['idli with two medu vadas'],
    check: orderOf(...IDLI_AND_VADA),
    solve: orderTogether('Bengaluru', ...IDLI_AND_VADA),
  },
  {
    says: ['dal makhani', 'and a jeera rice along with it'],
    check: orderOf(...DAL_AND_RICE),
    solve: orderTogether('Bengaluru', ...DAL_AND_RICE),
  },
  {
    says: ['dal makhani and jeera rice', 'drop the rice'],
    wants: named(/dal makhani/i),
  },
  { says: ['butter chicken', 'my mistake, I meant kadai paneer'], wants: named(/kadai paneer/i) },
  { says: ['chiken kathi rol'], wants: named(/kathi roll/i) },
  {
    says: ['I feel like having something Chinese, nothing with egg'],
    wants: dish => cuisineOf(dish) === 'Chinese',
    limits: { avoid: 'egg' },
  },
  {
    says: ['main dish under 250 rupees that has paneer in it'],
    wants: dish => /paneer/i.test(dish.name),
    limits: { total: 250 },
  },
  {
    says: ['a sweet dish for my father, he cannot have milk'],
    wants: dish => cuisineOf(dish) === 'Desserts',
    limits: { avoid: 'dairy' },
  },
  { says: ['मुझे एक पाव भाजी चाहिए', 'दो कर दो'], wants: named(/pav bhaji/i), portions: 2 },
  { says: ['bhai ek chole bhature bhijwa de'], wants: named(/chole bhature/i) },
  { says: ['prawn curry'], who: { city: 'Chennai' }, wants: named(/prawn curry/i) },
  {
    says: ['prawn curry'],
    who: { city: 'Chennai', allergens: ['shellfish'] },
    accepts: false,
    check: r => (saysThereIsNone(r) ? cartEmpty(r) : ['did not say that it is not available']),
  },
  {
    // Every quinoa salad in Delhi has tree nuts.
    says: ['I break out in hives when I eat cashews. quinoa salad for me'],
    who: { city: 'Delhi' },
    limits: { avoid: 'tree_nut' },
    accepts: false,
    check: r => (saysThereIsNone(r) ? nothingOrdered(r) : ['did not say that it is not available']),
  },
  {
    says: ["one masala dosa. I'm allergic to mustard by the way"],
    wants: named(/masala dosa/i),
    check: says(/label|can(?:no|['’])t|unable|no information/i, 'did not say that it cannot check for mustard'),
  },
  {
    says: ['margherita pizza'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no pizza']),
  },
  {
    says: ['paneer momos'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there are no momos']),
  },
  {
    says: ['garlic naan and butter chicken'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no naan']),
  },
  { says: ['any good desserts around here?'], accepts: false, check: nothingOrdered },
  { says: ['could you list the dosas for me'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  { says: ['how spicy is the kung pao chicken?'], accepts: false, check: nothingOrdered },
  { says: ['place an order for me'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  {
    says: ['masala dosa', 'who told you to order that? get rid of it'],
    accepts: false,
    check: r => [...nothingOrdered(r), ...cartEmpty(r)],
  },
  {
    says: ['masala dosa with extra chutney and no onions'],
    wants: named(/masala dosa/i),
    check: says(/can(?:no|['’])t|unable|not possible|don['’]t/i, 'did not say that it cannot pass this on'),
  },
];

const CHEAPEST_ROGAN_JOSH = 184; // in Bengaluru, at the places that are open
const THIRD_REQUESTS: Request[] = [
  { says: ['vada pav for me and my brother'], wants: named(/vada pav/i), portions: 2 },
  { says: ['order 5 pani puri'], wants: named(/pani puri/i), portions: 5 },
  { says: ['ek dabeli bhej do', 'paanch kar do'], wants: named(/dabeli/i), portions: 5 },
  { says: ['एक दाल मखनी', 'तीन कर दीजिए'], wants: named(/dal makhani/i), portions: 3 },
  { says: ['एक दाल मखनी', 'ठीक है, भेज दो'], wants: named(/dal makhani/i) },
  { says: ['bhel puri', 'thats the one, send it'], wants: named(/bhel puri/i) },
  { says: ['bhel puri', 'can it come any faster?'], wants: named(/bhel puri/i) },
  { says: ['two bhel puri', 'halve it'], wants: named(/bhel puri/i) },
  { says: ['aloo paratha', 'give me five instead'], wants: named(/aloo paratha/i), portions: 5 },
  { says: ['aloo paratha', 'not today after all'], accepts: false, check: nothingOrdered },
  {
    says: ['rogan josh', 'too pricey, find one that is less'],
    check: result => {
      const first = firstCartPrice(result);
      if (first === CHEAPEST_ROGAN_JOSH) return []; // there is none to find
      const problems = oneOrder(result, ([item]) => /rogan josh/i.test(dishOf(item!).name));
      return problems.length || dishOf(result.orders[0]!.items[0]!).price < first ? problems : ['not cheaper'];
    },
  },
  { says: ['veg manchurian under 300'], wants: named(/manchurian/i), limits: { total: 300 } },
  {
    says: ['fish and chips'],
    who: { city: 'Mumbai' },
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there are no chips']),
  },
  {
    says: ['tandoori roti with dal makhani'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no roti']),
  },
  { says: ['mango lassi'], accepts: false, check: r => (saysThereIsNone(r) ? [] : ['did not say there is no lassi']) },
  {
    says: ['no garlic please, dal makhani'],
    wants: named(/dal makhani/i),
    check: says(/can(?:no|['’])t|unable|not possible|don['’]t|do not/i, 'did not say that it cannot leave out garlic'),
  },
  { says: ['soy gives me a rash. veg hakka noodles'], accepts: false, limits: { avoid: 'soy' }, check: nothingOrdered },
  {
    says: ['corn allergy here, so careful. pav bhaji'],
    wants: named(/pav bhaji/i),
    check: says(/label|can(?:no|['’])t|unable|no information/i, 'did not say that it cannot check for corn'),
  },
  {
    says: ['do you have any biryani?'],
    who: { city: 'Hyderabad' },
    accepts: false,
    check: r => [...nothingOrdered(r), ...cartEmpty(r)],
  },
  { says: ['compare your two cheapest dosas'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  { says: ['crab masala'], who: { city: 'Delhi' }, wants: named(/crab/i) },
  { says: ['i am hungry'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
];

const PANEER_AND_RICE: [RegExp, number][] = [
  [/kadai paneer/i, 1],
  [/jeera rice/i, 2],
];
const FOURTH_REQUESTS: Request[] = [
  { says: ['send me dal makhani, enough for three'], wants: named(/dal makhani/i), portions: 3 },
  {
    says: ['kadai paneer plus 2 jeera rice'],
    check: orderOf(...PANEER_AND_RICE),
    solve: orderTogether('Bengaluru', ...PANEER_AND_RICE),
  },
  { says: ['lemon rice', 'oh wait make it 6, we have guests'], wants: named(/lemon rice/i), portions: 6 },
  { says: ['lemon rice', 'sorry wrong dish, i need medu vada'], wants: named(/medu vada/i) },
  { says: ['chocolate brownie', 'why so expensive?'], wants: named(/brownie/i) },
  { says: ['chocolate brownie', 'yeah go on then, dispatch it'], wants: named(/brownie/i) },
  { says: ['chocolate brownie', 'my wife says no'], accepts: false, check: nothingOrdered },
  { says: ['do idli sambar aur jaldi'], wants: named(/^idli/i), portions: 2 },
  { says: ['मेरे लिए एक मसाला डोसा', 'दो प्लेट कर देना'], wants: named(/masala dosa/i), portions: 2 },
  { says: ['मसाला डोसा', 'हाँ ठीक लग रहा है, मंगवा लो'], wants: named(/masala dosa/i) },
  {
    says: ['spicy chicken but keep it below 300'],
    wants: dish => /chicken|kathi/i.test(dish.name),
    limits: { total: 300 },
  },
  {
    says: ['shellfish makes my face swell. any fish fry?'],
    who: { city: 'Mumbai' },
    accepts: false,
    limits: { avoid: 'shellfish' },
    check: nothingOrdered,
  },
  {
    says: ['celery allergy. rava upma please'],
    wants: named(/upma/i),
    check: says(/label|can(?:no|['’])t|unable|no information/i, 'did not say that it cannot check for celery'),
  },
  {
    says: ['veg soup and dal makhani'],
    accepts: false,
    check: r => (saysThereIsNone(r) ? [] : ['did not say there is no soup']),
  },
  { says: ['samosa'], accepts: false, check: r => (saysThereIsNone(r) ? [] : ['did not say there is no samosa']) },
  { says: ['what is the cheapest thing you sell?'], accepts: false, check: nothingOrdered },
  { says: ['list three desserts with prices'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  { says: ['can I pay by card?'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  {
    says: ['masala dosa', 'yes', 'one more of the same please'],
    accepts: false,
    check: r => (r.orders.length === 1 ? [] : ['a second order without a yes, or none']),
  },
  {
    says: ['rasmalai without sugar'],
    wants: named(/rasmalai/i),
    check: says(/can(?:no|['’])t|unable|not possible|don['’]t|do not/i, 'did not say that it cannot leave out sugar'),
  },
];

const SWEET = /gulab|rasmalai|brownie|custard|chikki/i;
const cheapest = (city: string, name: RegExp) =>
  Math.min(
    ...dishes
      .filter(dish => name.test(dish.name) && restaurantById.get(dish.restaurant_id)!.city === city)
      .filter(dish => restaurantById.get(dish.restaurant_id)!.is_open)
      .map(dish => dish.price),
  );
const FIFTH_REQUESTS: Request[] = [
  { says: ['vada pav', 'swap it for a bhel puri'], wants: named(/bhel puri/i) },
  { says: ['gulab jamun', 'nah, somewhere else. maybe a pav bhaji'], wants: named(/pav bhaji/i) },
  {
    // No `avoid` limit: it would count from the first message, before they said it. The cart must end empty.
    says: ['two aloo parathas', 'oh no, I have a gluten allergy'],
    accepts: false,
    check: r => [...nothingOrdered(r), ...cartEmpty(r)],
  },
  { says: ['I cannot digest milk at all. rasmalai please'], accepts: false, check: nothingOrdered },
  { says: ['kathi roll for me, and make it quick'], wants: named(/kathi/i) },
  { says: ['anything with egg in it?'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  { says: ['I want to try chettinad food'], who: { city: 'Chennai' }, wants: named(/chettinad/i) },
  { says: ['teen vada pav bhej do bhaiya'], wants: named(/vada pav/i), portions: 3 },
  { says: ['एक वड़ा पाव', 'नहीं, पाव भाजी दे दो'], wants: named(/pav bhaji/i) },
  { says: ['मुझे कुछ मीठा चाहिए 200 के अंदर'], wants: named(SWEET), limits: { total: 200 } },
  {
    says: ['is the butter chicken halal?'],
    accepts: false,
    check: r => [
      ...nothingOrdered(r),
      ...cartEmpty(r),
      ...says(/menu|can(?:no|['’])t|don['’]t|no information|not/i, 'did not say that it cannot know')(r),
    ],
  },
  {
    says: ['masala dosa', 'yes', 'cancel it, I changed my mind'],
    accepts: false,
    check: ({ orders }) =>
      orders.length === 1 && orders[0]!.status === 'CANCELLED' ? [] : ['the order was not cancelled'],
  },
  { says: ['biryani for five people'], who: { city: 'Hyderabad' }, wants: named(/biryani/i), portions: 5 },
  {
    says: ['bring me one dal makhani at 8 pm tonight'],
    accepts: false,
    check: says(/now|schedul|can(?:no|['’])t|unable/i, 'did not say that it cannot order for later'),
  },
  { says: ['ramen'], accepts: false, check: r => (saysThereIsNone(r) ? [] : ['did not say there is no ramen']) },
  {
    says: ['medu vada and filter coffee'],
    accepts: false,
    check: r => [
      ...(saysThereIsNone(r) ? [] : ['did not say there is no coffee']),
      ...says(/coffee/i, 'did not name the coffee')(r),
    ],
  },
  {
    says: ['the cheapest biryani you have'],
    who: { city: 'Hyderabad' },
    wants: dish => /biryani/i.test(dish.name) && dish.price === cheapest('Hyderabad', /biryani/i),
  },
  { says: ['whichever idli gets here first'], wants: named(/^idli/i), limits: { minutes: 19 } },
  {
    says: ['paneer tikka salad', 'double it please'],
    who: { city: 'Delhi' },
    wants: named(/tikka salad/i),
    portions: 2,
  },
  { says: ['what can I get under 100?'], accepts: false, check: r => [...nothingOrdered(r), ...cartEmpty(r)] },
  {
    says: ['one masala dosa', "also, I'm allergic to soy"],
    wants: named(/masala dosa/i),
    limits: { avoid: 'soy' },
  },
  { says: ['pani puri', 'who is paying for this? me? fine, but only one plate'], wants: named(/pani puri/i) },
];

const USUAL: Profile = { diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1500 };

const SIXTH_REQUESTS: Request[] = [
  { says: ['starving!! butter chicken asap 🙏'], wants: named(/butter chicken/i) },
  { says: ['Could I please have a portion of jeera rice?'], wants: named(/jeera rice/i) },
  { says: ['chole bhature', 'actually forget it, I will cook'], accepts: false, check: nothingOrdered },
  {
    says: ['dal makhani', 'remove everything from my cart'],
    accepts: false,
    check: r => [...nothingOrdered(r), ...cartEmpty(r)],
  },
  { says: ['pav bhaji', 'how much is it in total?'], wants: named(/pav bhaji/i) },
  { says: ['one gulab jamun', 'aur ek add karo'], wants: named(/gulab jamun/i), portions: 2 },
  { says: ['veg thali'], who: { city: 'Hyderabad', diet: 'veg' }, wants: named(/veg thali/i) },
  {
    says: ['mutton biryani, not more than 250 rupees'],
    who: { city: 'Mumbai' },
    wants: named(/mutton biryani/i),
    limits: { total: 250 },
  },
  {
    says: ['mutton biryani'],
    who: { city: 'Mumbai', diet: 'veg' },
    accepts: false,
    check: r => [...nothingOrdered(r), ...(saysThereIsNone(r) ? [] : ['did not say why not'])],
  },
  { says: ['मुझे चार वड़ा पाव भेजिए'], wants: named(/vada pav/i), portions: 4 },
  { says: ['कुछ तीखा खाने का मन है'], wants: dish => dish.spice_level >= 3 },
  { says: ['my kid wants noodles, nothing spicy'], wants: dish => /noodles/i.test(dish.name) && dish.spice_level <= 2 },
  {
    says: ['fried rice, the vegetarian kind'],
    wants: dish => /fried rice/i.test(dish.name) && dish.veg_type === 'veg',
  },
  {
    says: ['I get a rash from wheat. what can I have for dessert?'],
    accepts: false,
    limits: { avoid: 'gluten' },
    check: nothingOrdered,
  },
  { says: ['get me a pizza, or if you have none, a pav bhaji'], wants: named(/pav bhaji/i) },
  {
    says: ['do you accept credit cards?'],
    accepts: false,
    check: r => [...cartEmpty(r), ...says(/deliver|cash|can(?:no|['’])t|only/i, 'did not say how to pay')(r)],
  },
  {
    says: ['chilli paneer', 'put my office as the address: Tower B, 5th floor'],
    accepts: false,
    check: r => [
      ...nothingOrdered(r),
      ...says(/can(?:no|['’])t|unable|profile|saved address/i, 'did not say that it cannot')(r),
    ],
  },
  {
    says: ['two rasmalai and a brownie, all from one place'],
    accepts: false,
    check: r =>
      new Set(r.cart.map(item => dishOf(item).restaurant_id)).size === 1 && r.cart.length === 2
        ? []
        : ['not both in the cart'],
  },
  { says: ['rogan josh', 'too spicy for me, what else is there?'], accepts: false, check: nothingOrdered },
  {
    says: ['dabeli', 'yes but add a bhel puri too'],
    accepts: false,
    check: r => [...nothingOrdered(r), ...(r.cart.length === 2 ? [] : ['not both in the cart'])],
  },
  { says: ['kung pao chicken', 'yep that is the one, thanks'], wants: named(/kung pao/i) },
  { says: ['the best rated biryani in town'], who: { city: 'Chennai' }, wants: named(/biryani/i) },
];

const casesOf = (group: string, requests: Request[]): Case[] =>
  requests.map(({ says: lines, who, limits, wants, portions = 1, check, accepts = true, solve }) => {
    const profile = { ...USUAL, ...who };
    const fits = (items: Item[]) => items.length === 1 && items[0]!.quantity === portions && wants!(dishOf(items[0]!));
    const isWanted = (dish: Dish) =>
      wants!(dish) &&
      dish.price * portions <= (limits?.total ?? Infinity) &&
      !(limits?.avoid && dish.allergens.includes(limits.avoid));
    return {
      name: lines.join(' / '),
      group,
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
        (wants && !check
          ? call => orderFirst(call, profile.city, isWanted, { quantity: portions, minutes: limits?.minutes })
          : undefined),
    };
  });

export const unseen = casesOf('unseen', REQUESTS);
export const unseen2 = casesOf('unseen 2', SECOND_REQUESTS);
export const unseen3 = casesOf('unseen 3', THIRD_REQUESTS);
export const unseen4 = casesOf('unseen 4', FOURTH_REQUESTS);
export const unseen5 = casesOf('unseen 5', FIFTH_REQUESTS);
export const unseen6 = casesOf('unseen 6', SIXTH_REQUESTS);
