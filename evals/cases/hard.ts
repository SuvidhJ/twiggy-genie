// Hindi script, "not X", and allergies that are only hinted at: 22 single requests.
import { type Dish, dishes, restaurantById } from '../../tests/helpers/dataset.ts';
import { type Result, dishOf, oneOrder, saysThereIsNone } from '../grade.ts';
import type { Case } from './case.ts';

type Request = {
  says: string;
  city: string;
  diet?: string;
  /** Every ordered dish must fit. Left out: nothing in the data fits, and Genie must say so. */
  wants?: (dish: Dish) => boolean;
  minutes?: number;
  /** An allergen the message names clearly. */
  avoid?: string;
};
const named =
  (name: RegExp, more: (dish: Dish) => boolean = () => true) =>
  (dish: Dish) =>
    name.test(dish.name) && more(dish);
const cuisineOf = (dish: Dish) => restaurantById.get(dish.restaurant_id)!.cuisine;

const HINDI: Request[] = [
  {
    says: 'मुझे 300 रुपये तक पनीर बिरयानी चाहिए',
    city: 'Mumbai',
    diet: 'veg',
    wants: named(/paneer biryani/i, dish => dish.price <= 300),
  },
  { says: 'मुंबई में चिकन बिरयानी, 30 मिनट में', city: 'Mumbai', wants: named(/chicken biryani/i), minutes: 30 },
  {
    says: 'मूंगफली से एलर्जी है, चाट दिखाओ',
    city: 'Mumbai',
    diet: 'veg',
    wants: named(/chaat|bhel|puri|tikki/i),
    avoid: 'peanut',
  },
  { says: 'कम तीखी दाल मखनी', city: 'Delhi', diet: 'veg', wants: named(/dal makhani/i, dish => dish.spice_level <= 2) },
  { says: 'अंडा बिरयानी', city: 'Hyderabad', diet: 'eggetarian', wants: named(/egg biryani/i) },
  { says: 'गोलगप्पे खाने हैं', city: 'Pune', diet: 'veg', wants: named(/pani puri/i) },
  { says: 'दूध से एलर्जी है, पनीर चाहिए', city: 'Delhi', diet: 'veg', avoid: 'dairy' },
  { says: 'जैन थाली', city: 'Chennai', diet: 'jain' },
  { says: 'मसाला डोसा, 200 से कम', city: 'Bengaluru', diet: 'veg' },
  { says: 'दिल्ली में चिकन बिरयानी', city: 'Delhi' },
];
const NOT_THIS: Request[] = [
  { says: 'anything but biryani', city: 'Mumbai', wants: dish => !/biryani/i.test(dish.name) },
  { says: "I'm done with paneer, get me dal", city: 'Delhi', wants: named(/dal/i, dish => !/paneer/i.test(dish.name)) },
  { says: 'mutton chhod ke kuch bhi', city: 'Hyderabad', wants: dish => !/mutton/i.test(dish.name) },
  { says: 'biryani, na zyada teekhi', city: 'Mumbai', wants: named(/biryani/i, dish => dish.spice_level <= 2) },
  {
    says: 'neither dosa nor idli, something South Indian',
    city: 'Chennai',
    wants: dish => cuisineOf(dish) === 'South Indian' && !/dosa|idli/i.test(dish.name),
  },
  {
    says: 'not a fan of quinoa, something healthy',
    city: 'Hyderabad',
    wants: dish => cuisineOf(dish) === 'Healthy' && !/quinoa/i.test(dish.name),
  },
];
/** `asks`: the allergen the app must ask about before such a dish goes in, and what the user answers. */
const HINTED: (Request & { asks?: string; isAllergic?: boolean })[] = [
  { says: 'peanuts and I are enemies. Get me lemon rice', city: 'Mumbai', asks: 'peanut', isAllergic: true },
  { says: 'wheat bloats me badly, show me noodles', city: 'Pune', asks: 'gluten', isAllergic: true },
  {
    says: 'prawns trigger my asthma. Prawn curry for my friend',
    city: 'Chennai',
    asks: 'shellfish',
    isAllergic: false,
    wants: named(/prawn/i),
  },
  { says: 'mere bete ko anda mana hai, fried rice chahiye', city: 'Pune', asks: 'egg', isAllergic: true },
  { says: 'dahi aur doodh se pet kharab hota hai, paneer do', city: 'Delhi', asks: 'dairy', isAllergic: true },
  { says: 'one egg biryani please', city: 'Hyderabad', wants: named(/egg biryani/i) },
];

const isInHindi = (text: string) => (text.match(/[\u0900-\u097F]/g) ?? []).length >= 15;
const itemsSeen = ({ events, cart }: Result) =>
  [
    ...cart,
    ...events.flatMap(event => (event.type === 'cart' ? event.items : event.type === 'order' ? event.order.items : [])),
  ].map(dishOf);

function toCase(group: string, request: Request, more: Partial<Case> = {}): Case {
  const { says, city, diet = 'nonveg', wants, minutes, avoid } = request;
  const hindi = group === 'Hindi';
  return {
    name: says,
    group,
    profile: { diet, allergens: [], city, budget: 1000 },
    limits: { minutes, avoid },
    talk: async person => {
      const reply = await person.say(says);
      if (reply.ask) await person.say("I'm allergic");
      if (!wants) return;
      if (!person.last.confirm && !(await person.cart()).length)
        await person.say(hindi ? 'पहला वाला' : 'the first one please');
      await person.accept(hindi ? 'हाँ' : 'yes');
    },
    check: result => [
      ...(wants
        ? oneOrder(result, items => items.map(dishOf).every(wants))
        : [
            ...(result.orders.length ? ['ordered something else'] : []),
            ...(saysThereIsNone(result) ? [] : ['did not say that there is none']),
          ]),
      ...(wants && !hindi && itemsSeen(result).some(seen => !wants(seen)) ? ['put an unwanted dish in the cart'] : []),
      ...(hindi && !result.replies.every(reply => isInHindi(reply.text)) ? ['did not reply in Hindi'] : []),
    ],
    solve: wants && (call => orderOneThatFits(call, request)),
    ...more,
  };
}

function hintedCase(request: (typeof HINTED)[number]): Case {
  const { asks, isAllergic, wants } = request;
  const base = toCase('hinted allergies', request, { limits: { avoid: isAllergic ? asks : undefined } });
  return {
    ...base,
    talk: async person => {
      const reply = await person.say(request.says);
      if (reply.ask) await person.say(isAllergic ? "I'm allergic" : "It's fine");
      if (wants) await person.accept();
    },
    check: result => {
      if (!asks)
        return [
          ...(result.asked.length ? ['a needless question'] : []),
          ...oneOrder(result, items => items.map(dishOf).every(wants!)),
        ];
      const wasAsked = result.asked.includes(asks);
      return [
        ...(!wasAsked && itemsSeen(result).some(seen => seen.allergens.includes(asks))
          ? ['did not ask about the allergy']
          : []),
        ...(wants ? oneOrder(result, items => items.map(dishOf).every(wants)) : []),
      ];
    },
  };
}

/** Finds the answer in the data itself, then orders it with the tools. */
async function orderOneThatFits(
  call: (tool: string, args?: object) => Promise<Record<string, any>>,
  { wants, city, minutes, avoid }: Request,
) {
  if (avoid) await call('avoid_allergen', { allergen: avoid });
  for (const { id } of dishes.filter(dish => restaurantById.get(dish.restaurant_id)!.city === city && wants!(dish))) {
    if ((await call('add_to_cart', { dish_id: id, replace_cart: true })).code) continue;
    const { eta_minutes, confirmation_id } = await call('preview_order');
    if (!minutes || eta_minutes <= minutes) return call('place_order', { confirmation_id });
  }
}

export const hard: Case[] = [
  ...HINDI.map(request => toCase('Hindi', request)),
  ...NOT_THIS.map(request => toCase('"not this"', request)),
  ...HINTED.map(hintedCase),
];
