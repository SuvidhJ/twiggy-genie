// Runs the card: shows what a tool answered, and calls a tool when the person presses a button.
// An order is placed in one function only, `place`, and only the button on the ticket calls it.
import { button, el } from './elements.js';
import { answerOf, ask, callTool, listen, tell } from './host.js';
import { cartScreen, menuScreen, refusalScreen, searchScreen, ticketScreen, trackerScreen } from './screens.js';
import { refusalOf, rupees } from './words.js';

const CHECK_EVERY = 15_000;
const page = document.getElementById('card'); // a fieldset: disabling it disables every button inside
const news = document.getElementById('news'); // screen readers say what is put here

/** The newest cart, once this card has seen it. */
let cart = null;
/** Draws the dishes the card began with, to go back to. */
let showDishes = null;
/** Draws the present screen again, after the cart changed. */
let redraw;
let notice;
let nextCheck;

// ---------- Showing

/** Without `focus` it stays where it was: a tracker that moves must not pull a reader away. */
function draw(pieces, focus = document.activeElement?.id) {
  clearTimeout(nextCheck);
  page.replaceChildren(...pieces.flat(3).filter(Boolean));
  if (focus) (document.getElementById(focus) ?? document.getElementById('title'))?.focus();
}

/** Says something under what is already there, or beside the dish it is about. */
function say(words, buttons = [], near = page) {
  notice?.remove();
  notice = el('div.notice', { role: 'alert' }, el('p', words), buttons.length > 0 && el('div.row', buttons));
  near.append(notice);
}

function openDishes(screen, focus, showAll = false) {
  showDishes = redraw = next => openDishes(screen, next, showAll);
  act.showAll = () => openDishes(screen, 'title', true);
  draw(screen(showAll), focus);
}

function openCart(newest, focus) {
  cart = newest;
  redraw = next => draw(cartScreen(cart, act), next);
  redraw(focus);
}

/** Shows where an order is, and asks again until it is over. */
async function follow(orderId, focus) {
  const order = await callTool('track_order', { order_id: orderId });
  if (order.code) return say(refusalOf(order), [button('Try again', () => follow(orderId, 'title'))]);
  draw(trackerScreen(order, act), focus);
  news.textContent = `${order.restaurant}: ${document.getElementById('title').textContent}`;
  if (!['DELIVERED', 'CANCELLED'].includes(order.status)) nextCheck = setTimeout(follow, CHECK_EVERY, orderId);
}

/** What the assistant's own call answered. The kind of answer decides the screen. Nothing here orders or changes. */
function showAnswer(answer) {
  if (answer.order_id) void follow(answer.order_id);
  else if (answer.code === 'SECOND_CONFIRMATION_REQUIRED') {
    // This answer has a total but no dishes, and nobody should agree to dishes that they cannot see.
    draw([]);
    say(refusalOf(answer), act.canPress ? [button('See the order', act.preview)] : []);
  } else if (answer.code) openDishes(() => refusalScreen(answer, cart, act));
  else if (answer.confirmation_id) draw(ticketScreen(answer, act));
  else if (answer.restaurants) openDishes(showAll => searchScreen(answer, cart, act, showAll));
  else if (answer.dishes) openDishes(showAll => menuScreen(answer, cart, act, showAll));
  else if (answer.items) openCart(answer);
}

// ---------- What the buttons do

/** Runs a tool for a press. Nothing else can be pressed until it answers. */
async function run(name, args) {
  const pressed = document.activeElement;
  page.disabled = true;
  const answer = await callTool(name, args);
  page.disabled = false;
  pressed?.focus();
  return answer;
}

/** The assistant does not see the presses, and would talk about an old cart. Each note replaces the one before. */
const tellAssistant = text => ask('ui/update-model-context', { content: [{ type: 'text', text }] }).catch(() => {}); // not every host can

const act = {
  /** False when the host lets a card show things but not call tools. */
  canPress: true,
  canGoBack: () => showDishes !== null,
  back: () => showDishes('title'),

  async setPortions(dish, quantity, extra) {
    const isThere = cart?.items.some(item => item.dish_id === dish.id && !item.added_by);
    const answer = isThere
      ? await run('update_cart', { dish_id: dish.id, quantity })
      : await run('add_to_cart', { dish_id: dish.id, ...extra });
    if (answer.code) {
      const row = document.getElementById(`more-${dish.id}`)?.closest('li');
      if (answer.code !== 'DIFFERENT_RESTAURANT') return say(refusalOf(answer), [], row);
      const replace = button('Empty it and add this', () => act.setPortions(dish, 1, { replace_cart: true }));
      return say(refusalOf(answer), [replace, button('Keep my cart', () => notice.remove())], row);
    }
    cart = answer;
    redraw(`more-${dish.id}`);
    news.textContent = `Your cart: ${rupees(cart.total)}`;
    const lines = cart.items.map(item => `${item.quantity} x ${item.name} (${item.dish_id})`).join(', ');
    void tellAssistant(
      `The user changed the cart with buttons. Now in it: ${lines || 'nothing'}. Total ₹${cart.total}.`,
    );
  },

  async openCart() {
    const answer = await run('view_cart');
    if (answer.code) say(refusalOf(answer));
    else openCart(answer, 'title');
  },

  async preview() {
    const answer = await run('preview_order');
    if (answer.code) say(refusalOf(answer));
    else draw(ticketScreen(answer, act), 'title');
  },

  async place(order) {
    const answer = await run('place_order', { confirmation_id: order.confirmation_id });
    if (answer.order_id) {
      // Placed now, or by an earlier press whose answer was lost.
      cart = null;
      void tellAssistant(`The user pressed Place order. Order ${answer.order_id} is placed. Do not place it again.`);
      return follow(answer.order_id, 'title');
    }
    // A large order: a second question with an id of its own, which needs a press of its own.
    if (answer.code === 'SECOND_CONFIRMATION_REQUIRED') draw(ticketScreen({ ...order, ...answer }, act), 'title');
    else say(refusalOf(answer), [button('See the order again', act.preview)]);
  },

  askToCancel(order) {
    const cancel = async () => {
      const answer = await run('cancel_order', { order_id: order.order_id });
      if (answer.code) return say(refusalOf(answer));
      void tellAssistant(`The user cancelled order ${order.order_id}.`);
      await follow(order.order_id, 'title');
    };
    clearTimeout(nextCheck); // the next check would draw over the question
    say('Cancel this order?', [
      button('Yes, cancel it', cancel),
      button('Keep it', () => follow(order.order_id, 'title')),
    ]);
  },
};

// ---------- The host

const HOST_COLOURS = ['--color-background-primary', '--color-text-primary'];

/** The host's light or dark, font and colours. Its background without its text colour could be unreadable. */
function dress({ theme, styles }) {
  const root = document.documentElement.style;
  if (theme) root.colorScheme = theme;
  const variables = styles?.variables ?? {};
  for (const [name, value] of Object.entries(variables))
    if (value && (!name.startsWith('--color') || HOST_COLOURS.every(needed => variables[needed])))
      root.setProperty(name, value);
}

listen({
  'ui/notifications/tool-result': result => showAnswer(answerOf(result)),
  'ui/notifications/tool-cancelled': () => draw([el('p.quiet', 'Stopped.')]),
  'ui/notifications/host-context-changed': dress,
});

const { hostCapabilities, hostContext } = await ask('ui/initialize', {
  protocolVersion: '2026-01-26',
  appInfo: { name: 'twiggy-card', version: '1.0.0' },
  appCapabilities: { availableDisplayModes: ['inline'] },
});
act.canPress = Boolean(hostCapabilities?.serverTools);
dress(hostContext ?? {});
tell('ui/notifications/initialized', {});

// The host makes the frame as high as the page.
new ResizeObserver(() => {
  const height = Math.ceil(document.body.getBoundingClientRect().height);
  tell('ui/notifications/size-changed', { width: window.innerWidth, height });
}).observe(document.body);
