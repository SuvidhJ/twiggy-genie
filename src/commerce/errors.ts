// Every "no" the shop can say. A refusal has a code for programs and a message for assistants.
export class Refusal extends Error {
  code: RefusalCode;
  details: Record<string, any>;

  constructor(code: RefusalCode, details: Record<string, any> = {}) {
    super(code);
    this.code = code;
    this.details = details;
  }

  /** What a tool returns: the code, a sentence that says what to do next, and the facts. */
  toResult() {
    return { code: this.code, message: MESSAGES[this.code](this.details), ...this.details };
  }
}

export type RefusalCode = keyof typeof MESSAGES;
type Details = Record<string, any>;
const list = (words: string[] = []) => words.join(', ');

const MESSAGES = {
  PROFILE_MISSING: () =>
    'This user has not finished signing up: no diet, allergies or city yet. Ask them to open the Twiggy Genie website ' +
    'and complete their profile. Nothing can be searched or ordered before that.',
  INVALID_INPUT: (d: Details) =>
    `Nothing was done: these inputs are missing or have the wrong type: ${list(d.fields)}. Check the tool's input schema and try again.`,
  INVALID_FILTER: (d: Details) => `Could not read: ${list(d.fields)}. Correct these and search again.`,
  EMPTY_QUERY: () => 'The search text has no usable words. Send a dish name in English.',
  NOT_FOUND: (d: Details) =>
    d.no_orders
      ? 'This user has not ordered anything yet, so there is nothing to track.'
      : 'Nothing found for this user with that id. Check the id with a search or a list.',
  INVALID_QUANTITY: (d: Details) =>
    d.in_cart
      ? `Nothing was added: ${d.in_cart} of this dish are already in the cart, and ${d.asked} more would be over the limit of ${d.most}. ` +
        `At most ${d.most - d.in_cart} more can be added.`
      : 'Quantity must be a whole number from 1 to 50. In update_cart, 0 removes the dish.',
  NOT_IN_CART: () => 'That dish is not in the cart. Use add_to_cart to add it.',
  CART_EMPTY: () => 'The cart is empty. Add a dish first.',
  RESTAURANT_CLOSED: () => 'This restaurant is closed and cannot take orders. Search for open ones.',
  DIFFERENT_RESTAURANT: (d: Details) =>
    `The cart holds dishes from ${d.current}. One order comes from one restaurant. Ask the user, then call again with ` +
    'replace_cart true to drop the current cart.',
  ALLERGEN_BLOCKED: (d: Details) =>
    d.in_cart
      ? blockedInCart(d, 'contains an allergen avoided by')
      : `Not added: it contains ${list(d.hit)}, which this user avoids. Offer an alternative.`,
  DIET_BLOCKED: (d: Details) =>
    d.in_cart
      ? blockedInCart(d, 'does not fit the diet of')
      : `Not added: it does not fit the user's ${d.diet} diet. Offer an alternative.`,
  UNKNOWN_ALLERGEN: (d: Details) =>
    `We cannot check for that. Our dishes are labelled only for ${list(d.known)}. Tell the user.`,
  INVALID_CONFIRMATION: () => 'No order placed: this is not a valid confirmation id. Call preview_order first.',
  CONFIRMATION_EXPIRED: () => 'No order placed: this confirmation has expired. Call preview_order again.',
  CART_CHANGED: () =>
    'No order placed: the cart changed after the preview. Call preview_order again and show it to the user.',
  SECOND_CONFIRMATION_REQUIRED: (d: Details) =>
    `No order placed yet: the total is ₹${d.total}, above ₹2,000. Ask the user once more. If they agree, call place_order ` +
    'with the new confirmation_id.',
  ALREADY_USED: (d: Details) => `This confirmation was already used for order ${d.order_id}. No new order was made.`,
  CANNOT_CANCEL: (d: Details) =>
    d.status === 'CANCELLED'
      ? 'This order was already cancelled.'
      : `This order is ${d.status} and can no longer be cancelled.`,
  GUEST_DISH: (d: Details) =>
    `Nothing changed: Guest ${d.seat} added that dish, and only they or the user can change it, on the group order page.`,
  GROUP_OPEN: () =>
    'Nothing changed: friends have added dishes from the current restaurant. The user must end the group order on the page first.',
};

/** A dish already in the cart breaks a rule: say whose dish it is, whose rule, and who can remove it. */
function blockedInCart(d: Details, breaks: string) {
  const owner = d.added_by ? `added by ${d.added_by}` : "the user's dish";
  const eaters = String(d.who).replace(/\byou\b/, 'the user');
  const remove = d.added_by
    ? `${d.added_by} or the user can remove it on the group order page; you cannot.`
    : 'Remove it with update_cart, quantity 0.';
  return `No order placed: ${d.in_cart}, ${owner}${d.to_share ? ' to share' : ''}, ${breaks} ${eaters}. ${remove}`;
}
