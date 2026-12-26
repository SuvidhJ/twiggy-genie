// What the card says. The tools word their answers for an assistant; these words are for the person.

export const rupees = amount => `₹${amount.toLocaleString('en-IN')}`;
export const listed = names => names.join(', ').replaceAll('_', ' ');
export const count = (amount, one, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`;

export const SPICE = ['Not spicy', 'Very mild', 'Mild', 'Medium', 'Hot', 'Very hot'];
export const VEG = { veg: 'Vegetarian', egg: 'Contains egg', nonveg: 'Non-vegetarian' };
export const STAGES = [
  ['PLACED', 'Placed'],
  ['ACCEPTED', 'Accepted'],
  ['PREPARING', 'Cooking'],
  ['OUT_FOR_DELIVERY', 'On the way'],
  ['DELIVERED', 'Delivered'],
];

/** What the restaurant says is in it. Never "free of": we only know what is listed. */
export const allergensOf = names => (names.length ? `Contains ${listed(names)}` : 'No allergens listed');

const REFUSALS = {
  PROFILE_MISSING: () => 'Finish signing up on the Twiggy Genie website first.',
  NOT_FOUND: () => 'There is nothing to show yet.',
  NOT_IN_CART: () => 'That dish is no longer in your cart.',
  CART_EMPTY: () => 'Your cart is empty.',
  INVALID_QUANTITY: () => 'You can order 1 to 50 of a dish.',
  RESTAURANT_CLOSED: () => 'This restaurant is closed now.',
  DIFFERENT_RESTAURANT: d => `Your cart holds dishes from ${d.current}. One order comes from one restaurant.`,
  ALLERGEN_BLOCKED: d =>
    d.in_cart
      ? `Nothing was ordered. ${d.in_cart} contains something that a person eating it avoids: take it out first.`
      : `Not added: it contains ${listed(d.hit)}, which you avoid.`,
  DIET_BLOCKED: d =>
    d.in_cart
      ? `Nothing was ordered. ${d.in_cart} does not fit the diet of a person eating it: take it out first.`
      : `Not added: it does not fit your ${d.diet} diet.`,
  INVALID_CONFIRMATION: () => 'Nothing was ordered. Look at the order once more.',
  CONFIRMATION_EXPIRED: () => 'Nothing was ordered: this ticket is more than ten minutes old.',
  CART_CHANGED: () => 'Nothing was ordered: your cart has changed since this ticket was made.',
  SECOND_CONFIRMATION_REQUIRED: d => `Nothing is ordered yet. ${rupees(d.total)} is a large order, so we ask twice.`,
  CANNOT_CANCEL: d =>
    d.status === 'CANCELLED' ? 'This order was already cancelled.' : 'It is too late to cancel this order.',
  GUEST_DISH: () => 'A friend added that dish. It can be changed on the group order page.',
  GROUP_OPEN: () => 'Friends have added dishes from the restaurant in your cart. End the group order first.',
};
/** The last one also covers an order whose answer was lost: a second press never orders twice. */
export const refusalOf = answer => REFUSALS[answer.code]?.(answer) ?? 'That did not go through. Please try again.';

/** The facts in a text for an assistant ("the user's"), said to the person, without what the assistant should do. */
export const factsIn = text =>
  text
    .split(/(?<=\.) (?=[A-Z])/)
    .filter(sentence => !/^(Tell|Offer)\b/.test(sentence))
    .map(sentence =>
      sentence
        .replace(/, which (the|this) user avoids/, ', which you avoid')
        .replace(/ \(D\d+\)/g, '')
        .replaceAll("the user's", 'your')
        .replace(/ Tell .*$/, ''),
    );
