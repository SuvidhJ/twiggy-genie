// The published shape of every tool's answer. Loose on purpose: an answer may say more than the schema promises.
import { z } from 'zod';

const dish = z.looseObject({
  id: z.string(),
  name: z.string(),
  price: z.number().describe('Rupees'),
  spice_level: z.number().describe('0 none to 5 very hot'),
  veg_type: z.string(),
  allergens: z.array(z.string()),
});
const place = z.looseObject({
  id: z.string(),
  name: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  is_open: z.boolean(),
  dishes: z.array(dish.extend({ eta_minutes: z.number().describe('Cooking plus travel') })),
});
const cart = {
  restaurant: z.looseObject({ id: z.string(), name: z.string() }).nullable(),
  items: z.array(
    z.looseObject({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number(),
      price: z.number(),
      line_total: z.number(),
      added_by: z.string().optional().describe('A friend in the group order'),
    }),
  ),
  total: z.number().describe('Rupees'),
  budget: z.number().nullable(),
  over_budget: z.boolean(),
  over_budget_by: z.number(),
  cheaper_same_dish: z
    .array(z.looseObject({ instead_of: z.string(), dish_id: z.string(), price: z.number() }))
    .optional(),
  warnings: z.array(z.string()).describe('Tell the user each of these'),
  note: z.string().optional().describe('A hint for the assistant'),
};
const usual = z.looseObject({
  restaurant: z.looseObject({ id: z.string(), name: z.string() }),
  times_ordered: z.number(),
  total_today: z.number(),
  items: z.array(
    z.looseObject({ dish_id: z.string(), name: z.string(), quantity: z.number(), can_order: z.boolean() }),
  ),
});

const RESULTS = {
  search_restaurants: {
    summary: z.string().describe('What was found and what was hidden, in words'),
    total_matches: z.number(),
    not_understood: z.array(z.string()).optional().describe('Words that are on no menu, so they were not used'),
    restaurants: z.array(place),
    similar: z.array(place).describe('Different dishes; offer only as alternatives'),
    together: z
      .array(place)
      .optional()
      .describe('When no single dish matches: restaurants with several dishes that do together'),
    instead: z.array(place).optional().describe('When nothing matches: other food that fits the user'),
    hidden: z.record(z.string(), z.number()),
    ignored_filters: z.array(z.string()),
  },
  get_menu: {
    summary: z.string().describe('Whether anything here can be ordered now'),
    restaurant: z.looseObject({ id: z.string(), name: z.string(), is_open: z.boolean() }),
    dishes: z.array(dish),
    blocked_dishes: z.array(z.looseObject({ id: z.string(), name: z.string(), reason: z.string() })),
  },
  suggest_swaps: {
    summary: z.string(),
    in_cart: z.number().describe('Portions of the old dish in the cart: add as many of the new one'),
    instead_of: z.looseObject({ id: z.string(), name: z.string() }),
    swaps: z.array(
      z.looseObject({
        id: z.string(),
        name: z.string(),
        price: z.number(),
        spice_level: z.number(),
        same_dish: z.boolean(),
        price_change: z.number(),
      }),
    ),
  },
  add_to_cart: cart,
  update_cart: cart,
  view_cart: cart,
  avoid_allergen: {
    summary: z.string(),
    avoiding: z.array(z.string()),
    cart_conflicts: z.array(z.looseObject({ dish_id: z.string(), name: z.string() })),
  },
  preview_order: {
    ...cart,
    status: z.string().describe('Always NOT_PLACED'),
    confirmation_id: z.string().describe('For place_order, after the user agrees'),
    address: z.string(),
    eta_minutes: z.number(),
    needs_second_confirmation: z.boolean(),
  },
  place_order: { status: z.string(), order_id: z.string(), total: z.number(), eta_minutes: z.number() },
  track_order: {
    order_id: z.string(),
    status: z.string().describe('PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED'),
    restaurant: z.string(),
    total: z.number(),
    eta_minutes: z.number(),
    minutes_left: z.number(),
  },
  cancel_order: { order_id: z.string(), status: z.string() },
  get_profile: { diet: z.string(), allergens: z.array(z.string()), city: z.string(), budget: z.number().nullable() },
  get_order_history: {
    summary: z.string(),
    usual: usual.nullable(),
    orders: z.array(
      z.looseObject({
        order_id: z.string(),
        status: z.string(),
        total: z.number(),
        placed_at: z.string(),
        restaurant: z.looseObject({ id: z.string(), name: z.string() }),
        items: z.array(
          z.looseObject({ dish_id: z.string(), name: z.string(), quantity: z.number(), price: z.number() }),
        ),
      }),
    ),
  },
};

export type ToolName = keyof typeof RESULTS;

/** Every field is optional, because a refusal has none of them. Older MCP clients check refusals against this too. */
export const outputSchema = (tool: ToolName) =>
  z.looseObject({
    ...z.object(RESULTS[tool] as z.ZodRawShape).partial().shape,
    ignored_inputs: z.array(z.string()).optional().describe('Inputs that this tool does not have'),
    note: z.string().optional().describe('A hint for the assistant'),
    code: z.string().optional().describe('Only when refused: the reason, for programs'),
    message: z.string().optional().describe('Only when refused: what happened and what to do next'),
  });
