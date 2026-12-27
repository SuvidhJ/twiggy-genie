// Turns a tool call into a line a person can read.

type Data = Record<string, any> | undefined;

const LINES: Record<string, (input: Data, output: Data) => string> = {
  search_restaurants: (input, output) =>
    `Searched ${input?.query || input?.cuisine || 'the menus'}${limitsIn(input)}${foundIn(output)}`,
  get_menu: (_, output) => `Read the menu${output?.restaurant ? ` of ${output.restaurant.name}` : ''}`,
  suggest_swaps: (_, output) => `Looked for a swap${output?.instead_of ? ` for ${output.instead_of.name}` : ''}`,
  add_to_cart: (input, output) =>
    output?.items ? `Added ${input?.quantity ?? 1} x ${nameIn(input, output)}` : 'Add a dish',
  update_cart: (input, output) =>
    input?.quantity === undefined
      ? 'Changed the cart'
      : input.quantity === 0
        ? `${output?.items ? 'Removed' : 'Remove'} a dish`
        : `Set ${nameIn(input, output)} to ${input.quantity}`,
  view_cart: () => 'Checked the cart',
  avoid_allergen: input => (input?.allergen ? `Avoid ${input.allergen}` : 'Saved to avoid:'),
  preview_order: () => 'Prepared the order',
  place_order: () => 'Place the order:',
  track_order: () => 'Checked the order',
  cancel_order: () => 'Cancel the order',
  get_order_history: () => 'Looked at past orders',
};

export const describeStep = (tool: string, input?: unknown, output?: unknown) =>
  LINES[tool]?.(input as Data, output as Data) ?? tool;

const nameIn = (input: Data, output: Data) =>
  output?.items?.find((item: any) => item.dish_id === String(input?.dish_id).toUpperCase())?.name ?? 'a dish';

const foundIn = (output: Data) =>
  output && !output.code
    ? `: ${output.total_matches} found${output.hidden?.allergen ? `, ${output.hidden.allergen} hidden for your allergies` : ''}`
    : '';

const limitsIn = (input: Data) =>
  [
    input?.max_price && `under ₹${input.max_price}`,
    input?.max_eta_minutes && `within ${input.max_eta_minutes} min`,
    input?.max_spice !== undefined && `spice up to ${input.max_spice}`,
    input?.min_spice !== undefined && `spice from ${input.min_spice}`,
    input?.exclude?.length && `without ${[input.exclude].flat().join(', ')}`,
  ]
    .filter(Boolean)
    .map(limit => `, ${limit}`)
    .join('');

const REASONS: Record<string, string> = {
  ALLERGEN_BLOCKED: 'blocked: allergen',
  DIET_BLOCKED: 'blocked: diet',
  RESTAURANT_CLOSED: 'restaurant closed',
  DIFFERENT_RESTAURANT: 'other restaurant in cart',
  ASK_FIRST: 'asking you first',
  SECOND_CONFIRMATION_REQUIRED: 'asking you once more',
  NOT_RUN: 'skipped',
};
export const refusalOf = (output: unknown) => {
  const code = (output as Data)?.code as string | undefined;
  return code && (REASONS[code] ?? code.replaceAll('_', ' ').toLowerCase());
};
