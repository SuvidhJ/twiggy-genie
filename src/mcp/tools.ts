// The thirteen tools: name, description, inputs, and the function in src/commerce that does the work.
// Outside assistants see only these descriptions, so the "ask the user first" rules are written here.
import { avoidAllergen, addDish, setQuantity, viewCart } from '../commerce/cart.ts';
import type { RefusalCode } from '../commerce/errors.ts';
import { orderHistory } from '../commerce/history.ts';
import { getMenu, suggestSwaps } from '../commerce/menu.ts';
import { cancelOrder, placeOrder, previewOrder, trackOrder } from '../commerce/order.ts';
import { searchRestaurants } from '../commerce/search.ts';
import { getProfile } from '../commerce/shopper.ts';
import { CUISINES } from '../commerce/words.ts';
import { type Fields, type Reading, catalogueId, number, quantity, required, text, words, yesNo } from './fields.ts';
import type { ToolName } from './outputs.ts';

export type Tool = {
  /** For people: what an assistant's app shows while the tool runs. */
  title: string;
  description: string;
  input: Fields;
  kind: 'reads' | 'changes' | 'destructive';
  /** Doing it twice leaves the same as doing it once, so a lost answer can be asked for again. */
  isRepeatable?: true;
  /** What to answer when an input is missing or cannot be read. INVALID_INPUT unless stated. */
  ifUnreadable?: RefusalCode;
  run: (userId: string, reading: Reading<any>) => Promise<object>;
};
/** Ties the type of `args` to the fields listed in `input`. */
const tool = <F extends Fields>(
  definition: Omit<Tool, 'input' | 'run'> & {
    input: F;
    run: (userId: string, reading: Reading<F>) => Promise<object>;
  },
): Tool => definition;

const dishId = required(catalogueId('Such as D0001', ['dishId', 'id', 'item_id', 'dish']));
/** Asking for 50 is no reason to refuse. */
const upTo20 = (limit?: number) => (limit === undefined ? undefined : Math.min(20, Math.max(1, Math.floor(limit))));
const orderId = (description: string) => text(description, ['orderId', 'id']);

export const TOOLS: Record<ToolName, Tool> = {
  search_restaurants: tool({
    title: 'Find food',
    kind: 'reads',
    ifUnreadable: 'INVALID_FILTER',
    description:
      "Find dishes in open restaurants in the user's city. Always applies the user's saved diet, allergens and budget. " +
      'Returns restaurants with matching dishes, best first, and counts of dishes hidden for safety or budget. ' +
      'If total_matches is 0, say so. Dishes under similar are different dishes: offer them only as alternatives.',
    input: {
      query: text('Dish or cuisine words in English. "non veg" keeps only dishes with meat, fish or seafood', [
        'q',
        'search',
        'dish',
      ]),
      cuisine: text(CUISINES.join(', ')),
      veg_only: yesNo('Only vegetarian dishes', ['veg', 'vegetarian', 'vegOnly', 'is_veg']),
      max_price: number("Highest dish price in rupees. It does not raise the user's budget", [
        'maxPrice',
        'price_max',
        'priceMax',
      ]),
      min_rating: number('Lowest restaurant rating', ['minRating', 'rating'], { min: 0, max: 5 }),
      max_eta_minutes: number(
        'Longest wait in minutes, including travel. The exact time counts: a dish shown as 30 can be just over 30',
        ['max_eta', 'maxEta', 'eta', 'maxEtaMinutes', 'max_delivery_minutes'],
      ),
      min_spice: number('0 none to 5 very hot; use 3 for spicy', ['minSpice'], { min: 0, max: 5 }),
      max_spice: number('Use 1 or 2 for mild', ['maxSpice'], { min: 0, max: 5 }),
      exclude: words(
        'Dish or cuisine words the user does not want, for example paneer. For an allergy use avoid_allergen',
        ['excluded', 'exclude_words', 'not'],
      ),
      sort: text(
        'cheapest, fastest, best_restaurant (highest restaurant rating) or best_dish (highest dish rating, also used when empty)',
        ['sort_by', 'sortBy', 'order_by'],
      ),
      limit: number('Most dishes to return, up to 20'),
    },
    run: async (user, { args, unknown }) => {
      const result = await searchRestaurants(user, { ...args, limit: upTo20(args.limit) });
      if (!unknown.length) return result;
      return {
        ...result,
        summary: `${result.summary} Not filters we have, so not used: ${unknown.join(', ').slice(0, 80)}.`,
        ignored_filters: unknown,
      };
    },
  }),

  get_menu: tool({
    title: 'Read a menu',
    kind: 'reads',
    description:
      "Get one restaurant's menu by restaurant_id, for example R001. dishes can be ordered by this user while it is open. " +
      'blocked_dishes cannot, and each gives the reason.',
    input: { restaurant_id: required(catalogueId('Such as R001', ['restaurantId', 'id'])) },
    run: (user, { args }) => getMenu(user, args.restaurant_id),
  }),

  suggest_swaps: tool({
    title: 'Suggest a swap',
    kind: 'reads',
    description:
      'Find up to three dishes at the same restaurant to replace one, for requests such as "make it less spicy" or ' +
      '"swap the paneer for something milder" (exclude: paneer). All fit the user\'s diet and allergens. Changes nothing. ' +
      'To swap: add the new dish, and remove the old one only after that succeeded.',
    input: {
      dish_id: dishId,
      less_spicy: yesNo('Only dishes with less spice. Default true', ['lessSpicy', 'milder']),
      exclude: words('Words the new dish must not have, for example paneer', ['without']),
    },
    run: (user, { args }) => suggestSwaps(user, args),
  }),

  add_to_cart: tool({
    title: 'Add to cart',
    kind: 'changes',
    description:
      "Add a dish to the user's one cart by dish_id, for example D0001. Adds to any quantity already there. " +
      "Refuses dishes with the user's allergens or outside their diet, and returns safe alternatives. " +
      'A cart holds one restaurant: to switch, ask the user, then send replace_cart true.',
    input: {
      dish_id: dishId,
      quantity: quantity('Portions to add. Default 1'),
      replace_cart: yesNo('True only after the user agrees to drop the current cart', ['replaceCart']),
    },
    run: (user, { args }) => addDish(user, args),
  }),

  update_cart: tool({
    title: 'Change the cart',
    isRepeatable: true,
    kind: 'changes',
    description:
      'Set the exact quantity of a dish already in the cart. 0 removes it. For "make it two", send quantity 2.',
    input: { dish_id: dishId, quantity: required(quantity('Exact quantity; 0 removes')) },
    run: (user, { args }) => setQuantity(user, args),
  }),

  view_cart: tool({
    title: 'View the cart',
    kind: 'reads',
    description: "Show the user's cart: items, prices in rupees, total, and whether it is over their budget.",
    input: {},
    run: user => viewCart(user),
  }),

  avoid_allergen: tool({
    title: 'Avoid an allergen',
    isRepeatable: true,
    kind: 'changes',
    description:
      'Record an allergy the user mentions, so that search and the cart avoid it from now on. ' +
      'Can only add, never remove: the user removes one on the website. Lists dishes already in the cart that must go.',
    input: {
      allergen: required(
        text('One of dairy, egg, fish, gluten, peanut, shellfish, soy, tree_nut', ['allergens', 'name']),
      ),
    },
    run: (user, { args }) => avoidAllergen(user, args.allergen),
  }),

  preview_order: tool({
    title: 'Preview the order',
    kind: 'changes',
    description:
      'Prepare the order without placing it. Returns items, total, address, arrival time and a confirmation_id valid ' +
      'for 10 minutes. Show these to the user and wait for a clear yes before calling place_order. ' +
      'Call it alone, after all cart changes have finished. Any cart change needs a new preview.',
    input: {},
    run: user => previewOrder(user),
  }),

  place_order: tool({
    title: 'Place the order',
    isRepeatable: true,
    kind: 'destructive',
    ifUnreadable: 'INVALID_CONFIRMATION',
    description:
      'Place the order. Call only after the user has seen the preview and said yes. Needs the confirmation_id from ' +
      'preview_order. Above ₹2,000 the first call returns SECOND_CONFIRMATION_REQUIRED with a new id: ' +
      'ask the user again, then call with the new id.',
    input: {
      confirmation_id: required(
        text('From preview_order', ['confirmationId', 'confirmationID', 'confirmation', 'confirm_id', 'id']),
      ),
    },
    run: (user, { args }) => placeOrder(user, args.confirmation_id),
  }),

  track_order: tool({
    title: 'Track an order',
    kind: 'reads',
    description: "Get an order's current status and arrival time. Without order_id, returns the latest order.",
    input: { order_id: orderId('Leave out for the latest order') },
    run: (user, { args }) => trackOrder(user, args.order_id),
  }),

  cancel_order: tool({
    title: 'Cancel an order',
    isRepeatable: true,
    kind: 'destructive',
    description: 'Cancel an order by order_id. Works only while it is PLACED or ACCEPTED. Ask the user first.',
    input: { order_id: required(orderId('From place_order or track_order')) },
    run: (user, { args }) => cancelOrder(user, args.order_id),
  }),

  get_profile: tool({
    title: 'Read the profile',
    kind: 'reads',
    description:
      "Read the user's diet, allergens, city and usual budget. These always apply; you cannot change them here.",
    input: {},
    run: user => getProfile(user),
  }),

  get_order_history: tool({
    title: 'Past orders',
    kind: 'reads',
    description:
      "List the user's past orders, newest first, and work out their usual order, for requests such as 'my usual' or " +
      "'my usual from Dosa Cafe' (restaurant: Dosa Cafe). Says which dishes can still be ordered today. Adds nothing to the cart.",
    input: {
      restaurant: text('Restaurant name or id, for a request such as my usual from Dosa Cafe', [
        'restaurant_id',
        'restaurantId',
        'restaurant_name',
        'from',
      ]),
      limit: number('How many recent orders, up to 20'),
    },
    run: (user, { args }) => orderHistory(user, { ...args, limit: upTo20(args.limit) }),
  }),
};
