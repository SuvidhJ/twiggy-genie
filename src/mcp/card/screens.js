// The five screens. Each turns the answer of a tool into elements. What a button does is in `act`, in card.js.
import { button, drawing, el, plate } from './elements.js';
import { SPICE, STAGES, VEG, allergensOf, count, factsIn, listed, refusalOf, rupees } from './words.js';

const FEW = 4;
/** The heading takes the focus when a press brought a new screen, so that a screen reader starts there. */
const title = (words, look = 'h2') => el(look, { id: 'title', tabindex: '-1' }, words);
const notes = sentences => sentences.map(sentence => el('p.note', sentence));

/** Dishes to add, from a search, from a menu, or in place of one that was refused. */
function dishList(dishes, cart, act, showAll) {
  const shown = showAll ? dishes : dishes.slice(0, FEW);
  const items = cart?.items.reduce((sum, item) => sum + item.quantity, 0);
  return [
    el(
      'ul.dishes',
      shown.map(dish => dishRow(dish, cart, act)),
    ),
    shown.length < dishes.length && button(`Show ${dishes.length - shown.length} more`, act.showAll, { class: 'wide' }),
    items > 0 &&
      act.canPress &&
      el(
        'div.bar',
        el('p', `${count(items, 'item')} · `, el('strong', rupees(cart.total))),
        button('Review order', act.preview, { id: 'review' }),
      ),
  ];
}

const dishRow = (dish, cart, act) =>
  el(
    'li.dish',
    plate(dish.name),
    el(
      'div',
      el('h3', vegMark(dish.veg_type), dish.name),
      dish.restaurant && el('p', dish.restaurant),
      el(
        'p.quiet',
        [dish.eta_minutes && `${dish.eta_minutes} min`, SPICE[dish.spice_level]].filter(Boolean).join(' · '),
      ),
      dish.allergens && el(dish.allergens.length ? 'p.contains' : 'p.quiet', allergensOf(dish.allergens)),
    ),
    el('div.buy', el('strong.price', rupees(dish.price)), portions(dish, cart, act)),
  );

const vegMark = type => VEG[type] && drawing(type === 'veg' ? 'veg' : 'other', `mark ${type}`, VEG[type]);

/** "Add", or the number of portions between a minus and a plus. */
function portions(dish, cart, act) {
  if (!act.canPress || dish.locked) return null;
  const own = cart?.items.find(item => item.dish_id === dish.id && !item.added_by)?.quantity ?? 0;
  const press = (sign, quantity, id, label) =>
    button(sign, () => act.setPortions(dish, quantity), { id: `${id}-${dish.id}`, 'aria-label': label });
  if (!own) return press('Add', 1, 'more', `Add ${dish.name}`);
  return el(
    'div.portions',
    press('−', own - 1, 'less', own === 1 ? `Remove ${dish.name}` : `One ${dish.name} less`),
    el('span', { 'aria-label': `${own} in the cart` }, own),
    press('+', own + 1, 'more', `One more ${dish.name}`),
  );
}

export function searchScreen(found, cart, act, showAll) {
  const { allergen, diet, over_budget } = found.hidden;
  const isAllOverBudget = found.restaurants.length > 0 && found.total_matches === 0;
  const leftOut = [
    allergen && `${allergen} with ${listed(found.filters_applied.avoid)}`,
    diet && `${diet} outside your diet`,
    over_budget && !isAllOverBudget && `${over_budget} over your budget`,
  ].filter(Boolean);
  // What we cannot check must not get lost between the assistant's text and the card.
  const unchecked = factsIn(found.summary).filter(fact => /not labelled|not be checked/.test(fact));
  const [heading, dishes] = found.restaurants.length
    ? [isAllOverBudget ? 'All of these are over your budget' : 'Dishes for you', dishesOf(found.restaurants)]
    : found.closest
      ? ['Just outside your limits', found.closest.map(dish => ({ ...dish, restaurant: dish.restaurant.name }))]
      : found.together
        ? ['Together, from one kitchen', dishesOf(found.together)]
        : found.similar
          ? ['Not quite that, but close', dishesOf(found.similar)]
          : found.instead
            ? ['You cannot have that here. These fit you:', dishesOf(found.instead)]
            : ['Nothing like that here', []];
  return [
    title(heading),
    leftOut.length > 0 && el('p.quiet', `Left out for you: ${leftOut.join(', ')}.`),
    notes(unchecked),
    dishList(dishes, cart, act, showAll),
  ];
}

const dishesOf = places =>
  places.flatMap(place =>
    place.dishes.map(dish => ({ ...dish, restaurant: `${place.name} · ★\u00a0${place.rating}` })),
  );

export function menuScreen({ restaurant, dishes, blocked_dishes: blocked }, cart, act, showAll) {
  const reasonOf = ({ reason, allergens }) =>
    reason === 'diet' ? 'outside your diet' : `contains ${listed(allergens)}`;
  return [
    title(restaurant.name),
    !restaurant.is_open && el('p.quiet', 'Closed now.'),
    dishList(
      dishes.map(dish => ({ ...dish, locked: !restaurant.is_open })),
      cart,
      act,
      showAll,
    ),
    blocked.length > 0 &&
      el(
        'details',
        el('summary', `${count(blocked.length, 'dish', 'dishes')} left out for you`),
        el(
          'ul',
          blocked.map(dish => el('li', `${dish.name}: ${reasonOf(dish)}`)),
        ),
      ),
  ];
}

/** The server said no. For a dish it names others that are fine. */
export function refusalScreen(refusal, cart, act) {
  const others = refusal.alternatives ?? [];
  if (!others.length) return [title(refusalOf(refusal), 'h3')];
  return [
    el('div.refused', drawing('shield', 'shield'), title(refusalOf(refusal), 'h3')),
    el('p', 'These fit you:'),
    dishList(others, cart, act),
  ];
}

export function cartScreen(cart, act) {
  if (!cart.items.length)
    return [title('Your cart is empty'), act.canGoBack() && button('Back to the dishes', act.back)];
  return [
    el('header', title('Your cart'), el('p.quiet', cart.restaurant.name)),
    el(
      'ul.lines',
      cart.items.map(item =>
        el(
          'li',
          plate(item.name),
          el('span', item.name, item.added_by && el('small', `for ${item.added_by}`)),
          item.added_by ? el('span', `x ${item.quantity}`) : portions({ ...item, id: item.dish_id }, cart, act),
          el('span.sum', rupees(item.line_total)),
        ),
      ),
      el('li.total', el('span', 'Total'), el('strong.price', rupees(cart.total))),
    ),
    notes(cart.warnings.flatMap(factsIn)),
    act.canPress &&
      el(
        'div.row',
        button('Review order', act.preview, { class: 'primary', id: 'review' }),
        act.canGoBack() && button('Add more', act.back),
      ),
  ];
}

const WAKES_AFTER = 1000;

/** The order as it would be placed. Everything the person agrees to is on it, and the total is on the button. */
export function ticketScreen(order, act) {
  const isSecond = order.code === 'SECOND_CONFIRMATION_REQUIRED';
  const yes = button(
    `${isSecond ? 'Yes, place it for' : 'Place order,'} ${rupees(order.total)}`,
    () => act.place(order),
    { class: 'primary', id: 'place', disabled: true },
  );
  // The same finger, tapping twice, must not agree to something it has not seen yet.
  setTimeout(() => (yes.disabled = false), WAKES_AFTER);
  return [
    el(
      'section.ticket',
      { 'aria-labelledby': 'title' },
      el(
        'div.stub',
        el('div.top', el('p', order.restaurant.name), el('p.stamp', 'Not ordered yet')),
        title(isSecond ? 'This is a large order. Are you sure?' : 'Ready to order?'),
        el(
          'ul.lines',
          order.items.map(item =>
            el(
              'li',
              el('span', `${item.quantity} x ${item.name}`, item.added_by && el('small', `for ${item.added_by}`)),
              el('span.sum', rupees(item.line_total)),
            ),
          ),
        ),
      ),
      el(
        'div.stub',
        el('p.total', el('span', 'Total, paid on delivery'), el('strong.price', rupees(order.total))),
        el(
          'dl',
          el('div', el('dt', 'Arrives'), el('dd', `in about ${order.eta_minutes} minutes`)),
          el('div', el('dt', 'To'), el('dd', order.address)),
        ),
        notes(order.warnings.flatMap(factsIn)),
        act.canPress
          ? el('div.row', yes, button('Change', act.openCart))
          : el('p', 'To order it, say yes in the chat.'),
      ),
    ),
  ];
}

export function trackerScreen(order, act) {
  const stage = STAGES.findIndex(([status]) => status === order.status);
  if (stage < 0) return [title('Order cancelled'), el('p.quiet', `${order.restaurant}, ${rupees(order.total)}`)];
  const [, name] = STAGES[stage];
  const isOver = order.status === 'DELIVERED';
  const steps = el(
    'ol.road',
    STAGES.map(([, label], i) =>
      el('li', { class: i <= stage && 'reached', 'aria-current': i === stage && 'step' }, el('span', label)),
    ),
  );
  const trip = el(
    order.status === 'OUT_FOR_DELIVERY' ? 'div.trip.moving' : 'div.trip',
    drawing('rider', 'rider'),
    steps,
  );
  trip.style.setProperty('--stage', stage);
  return [
    el(
      'header.arrival',
      el(
        'div',
        title(isOver ? 'Delivered. Enjoy your meal!' : name),
        el('p.quiet', `${order.restaurant}, ${rupees(order.total)}`),
      ),
      !isOver && el('p.minutes', el('strong', order.minutes_left), ' min'),
    ),
    trip,
    stage < 2 && act.canPress && button('Cancel order', () => act.askToCancel(order), { id: 'cancel' }),
  ];
}
