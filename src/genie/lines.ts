// Everything Genie says that is written by our code and not by the model. Hindi when the user writes in Hindi letters.
import type { Dropped } from './truth-filter.ts';

export const isHindi = (text: string) => /[\u0904-\u0939]/.test(text);
export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const IN_HINDI: Record<string, string> = {
  peanut: 'मूंगफली',
  dairy: 'दूध',
  gluten: 'गेहूं (ग्लूटेन)',
  egg: 'अंडे',
  shellfish: 'झींगे',
  soy: 'सोया',
  tree_nut: 'मेवे',
  fish: 'मछली',
};
const foods = (allergens: string[], hindi: boolean) =>
  hindi
    ? allergens.map(allergen => IN_HINDI[allergen] ?? allergen).join(' और ')
    : allergens.map(allergen => allergen.replace('_', ' ')).join(' and ');

export function nowAvoiding(allergens: string[], takenOut: string[], stillInCart: string[], hindi: boolean) {
  const names = stillInCart.join(', ');
  const out = takenOut.join(', ');
  if (hindi) {
    return (
      `ठीक है। अब से मैं ${foods(allergens, true)} वाली चीज़ें नहीं दूंगा।` +
      (out && ` मैंने ${out} को आपके कार्ट से हटा दिया है।`) +
      (names && ` आपके कार्ट में अभी भी ${names} है। ऑर्डर से पहले उसे हटा दें।`)
    );
  }
  return (
    `Got it. I will avoid ${foods(allergens, false)} from now on.` +
    (out && ` I took ${out} out of your cart.`) +
    (names && ` Your cart still has ${names}. Please remove it before you order.`)
  );
}

/** They are allergic, and everything they asked for has it. */
export function noneWithout(
  allergens: string[],
  others: { name: string; price: number; restaurant?: string }[],
  hindi: boolean,
) {
  const list = others.map(({ name, price, restaurant }) => `${name} (${restaurant}, ${rupees(price)})`).join(', ');
  return hindi
    ? `यहाँ ${foods(allergens, true)} के बिना ऐसी कोई डिश नहीं है।${list && ` ये मिल सकते हैं: ${list}।`}`
    : `None of those comes without ${foods(allergens, false)} here.${list && ` You could have ${list}.`}`;
}
export const whatInstead = (hindi: boolean) => (hindi ? 'इसकी जगह क्या मंगाना चाहेंगे?' : 'What would you like instead?');
export const nowPortions = (quantity: number, name: string) => `${quantity} × ${name}.`;

export const areYouAllergic = (allergens: string[], hindi: boolean) =>
  hindi
    ? `आपने ${foods(allergens, true)} की बात की। क्या आपको इससे एलर्जी है?`
    : `You mentioned ${foods(allergens, false)}. Are you allergic to it?`;

/** Always the last question under a preview, so that a "yes" can only mean this order. */
export const askForYes = (total: number, hindi: boolean, dishes = '') =>
  hindi
    ? `${dishes && `${dishes}. `}यह ऑर्डर ${rupees(total)} का है। ऑर्डर करने के लिए "हाँ" कहें, या बताएं क्या बदलना है।`
    : `This order is ${dishes && `${dishes}, `}${rupees(total)}. Say yes to place it, or tell me what to change.`;
/** "Send it over" may well be a yes, but an order needs a plain one. */
export const onlyAfterYes = (hindi: boolean) =>
  hindi ? 'मैं साफ़ "हाँ" के बाद ही ऑर्डर करता हूँ।' : 'I only order after a plain yes.';
/** In place of a reply in which nothing was left. */
export function insteadOfUntrue(why: Dropped, hindi: boolean) {
  if (why === 'internal') return hindi ? 'पहले एक बात।' : 'One thing first.';
  if (why === 'held') return hindi ? 'इसे जोड़ने से पहले एक सवाल।' : 'One question before I add it.';
  if (why === 'reason') return hindi ? 'मेनू में कीमत की वजह नहीं लिखी होती।' : 'The menu does not say why it costs that.';
  if (why === 'cut' || why === 'asked') return hindi ? 'अभी की स्थिति यह है।' : 'This is where we are.';
  if (why === 'refused') return notAdded(hindi);
  if (why === 'order') return hindi ? 'अभी कुछ भी ऑर्डर नहीं हुआ है।' : 'Nothing is ordered yet.';
  return hindi
    ? 'यह मुझे मेनू में नहीं मिला। कुछ और खोजूँ?'
    : 'I could not find that on a menu. Shall I look for something else?';
}
export const nothingFound = (hindi: boolean) =>
  hindi ? 'ऐसा कोई व्यंजन आपके लिए नहीं मिला।' : 'I found no dish like that for you.';
export const placeNotFound = (hindi: boolean) =>
  hindi ? 'यह रेस्टोरेंट अभी उपलब्ध नहीं है।' : 'The restaurant you named is not available.';
export const notWhatWasAsked = (hindi: boolean) =>
  hindi
    ? 'आपने जो माँगा, वह आपके लिए उपलब्ध नहीं है। यह उसकी जगह है। '
    : 'What you asked for is not available for you, so this is something else instead. ';
export const notSold = (missing: string[], hindi: boolean) =>
  hindi ? `${missing.join(', ')}: यह किसी मेनू में नहीं है।` : `No menu here has ${missing.join(' or ')}.`;
/** The reply said that it was, and it is not. */
export const notAdded = (hindi: boolean) => (hindi ? 'यह डिश कार्ट में नहीं गई।' : 'That dish was not added to your cart.');
export const cannotCheck = (food: string, hindi: boolean) =>
  hindi
    ? `हमारे मेनू में ${food} की जानकारी नहीं होती, इसलिए मैं इसे जाँच नहीं सकता।`
    : `Our menus have no label for ${food}, so I cannot check for it.`;
export const onlyForNow = (hindi: boolean) =>
  hindi
    ? 'मैं बाद के लिए ऑर्डर नहीं कर सकता। "हाँ" कहते ही ऑर्डर अभी हो जाएगा।'
    : 'I cannot order for a later time: a yes orders it for now.';
export const overTheirLimit = (limit: number, isNoneForLess: boolean, hindi: boolean) =>
  hindi
    ? `यह आपके बताए ${rupees(limit)} से ज़्यादा है।${isNoneForLess ? ' इससे कम में ऐसा कुछ नहीं मिला।' : ''}`
    : `This is more than the ${rupees(limit)} you named${isNoneForLess ? ': I found nothing like it for less' : ''}.`;
export const cannotPromise = (left: string[], hindi: boolean) =>
  hindi
    ? `मेनू में सामग्री नहीं लिखी होती और मैं रसोई को संदेश नहीं भेज सकता, इसलिए ${left.join(', ')} के बिना का वादा नहीं कर सकता।`
    : `Menus do not list ingredients and I cannot pass on requests, so I cannot promise it without ${left.join(' or ')}.`;
export const nothingOrdered = (hindi: boolean) =>
  hindi ? 'कुछ भी ऑर्डर नहीं हुआ। आपका कार्ट वैसा ही है।' : 'Nothing was ordered. Your cart is as it was.';

// ---------- Answers to a tap. The page's buttons are in English.

const WHY_REFUSED: Record<string, (refusal: Record<string, any>) => string> = {
  ALLERGEN_BLOCKED: ({ hit }) => `contains ${foods(hit, false)}, which you avoid, so I did not add it`,
  DIET_BLOCKED: () => 'does not fit your diet, so I did not add it',
  RESTAURANT_CLOSED: () => 'cannot be ordered now: the restaurant is closed',
  GROUP_OPEN: () =>
    'was not added: friends have dishes from another restaurant in your cart. End the group order first',
};
export const tapRefused = (dish: string, refusal: Record<string, any>) =>
  `${dish} ${WHY_REFUSED[refusal.code]?.(refusal) ?? 'could not be added'}.`;
export const otherRestaurant = (current: string) =>
  `Your cart has dishes from ${current}, and one order comes from one restaurant. Shall I empty it first?`;
export const noSuchOrder = 'I could not find that order.';

const LIMIT = {
  en: "Genie has reached today's limit. You can still browse the menu, edit your cart and order from the cart panel.",
  hi: 'Genie की आज की सीमा पूरी हो गई है। आप मेन्यू देख सकते हैं, कार्ट बदल सकते हैं और कार्ट से ऑर्डर कर सकते हैं।',
};
export const limitReached = (hindi: boolean) => (hindi ? LIMIT.hi : LIMIT.en);

export type Trouble = 'limit' | 'failed' | 'empty';
type Cart = { items: { name: string; quantity: number }[]; total: number };

/** The model failed. Always say what happened to the cart, because it may have changed before that. */
export function modelTrouble(why: Trouble, cart: Cart | null, cartChanged: boolean, hindi: boolean) {
  const list = cart?.items.map(item => `${item.quantity} x ${item.name}`).join(', ');
  if (hindi) {
    const what = why === 'limit' ? LIMIT.hi : why === 'failed' ? 'कनेक्शन टूट गया।' : 'मैं यह पूरा नहीं कर सका।';
    const now = !cartChanged
      ? 'आपका कार्ट वैसा ही है।'
      : list
        ? `आपका कार्ट बदल गया है: ${list}, ${rupees(cart!.total)}। कुछ भी ऑर्डर नहीं हुआ है।`
        : 'आपका कार्ट अब खाली है। कुछ भी ऑर्डर नहीं हुआ है।';
    return `${what} ${now}${why === 'limit' ? '' : ' फिर से कोशिश करें?'}`;
  }
  const what = why === 'limit' ? LIMIT.en : why === 'failed' ? 'I lost my connection.' : 'I could not finish that.';
  const now = !cartChanged
    ? 'Your cart is unchanged.'
    : list
      ? `Your cart was updated: ${list}, ${rupees(cart!.total)}. Nothing is ordered.`
      : 'Your cart is now empty. Nothing is ordered.';
  return `${what} ${now}${why === 'limit' ? '' : ' Try again?'}`;
}

const ON_ITS_WAY: Record<string, string> = {
  PLACED: 'placed',
  ACCEPTED: 'accepted',
  PREPARING: 'being cooked',
  OUT_FOR_DELIVERY: 'on the way',
};

/** The true state after every reply. `order` is the newest one. */
export function statusLine(cart: Cart | null, order: { status?: string }) {
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  if (count) return `Cart: ${count} item${count > 1 ? 's' : ''}, ${rupees(cart!.total)} · Not ordered yet`;
  const progress = ON_ITS_WAY[order.status ?? ''];
  return `Cart is empty · ${progress ? `Your last order is ${progress}` : 'Not ordered yet'}`;
}
export const placedLine = (total: number, minutes: number) =>
  `Order placed · ${rupees(total)} · arriving in ${minutes} min`;

// ---------- What came of a yes. The tools' own messages speak to a model ("call preview_order again"); these speak
// to a person.

type Outcome = Record<string, any>;
const WHY_NOT: Record<string, (outcome: Outcome) => { en: string; hi: string }> = {
  CART_CHANGED: () => ({
    en: 'The cart changed after you saw the total. Ask me for the new total, then confirm.',
    hi: 'कुल रकम देखने के बाद कार्ट बदल गया। मुझसे नई रकम पूछें, फिर पुष्टि करें।',
  }),
  CONFIRMATION_EXPIRED: () => ({
    en: 'That total was shown more than 10 minutes ago. Ask me for it again, then confirm.',
    hi: 'वह रकम 10 मिनट से पहले दिखाई गई थी। मुझसे फिर पूछें, फिर पुष्टि करें।',
  }),
  INVALID_CONFIRMATION: () => ({
    en: 'That total is no longer valid. Ask me for it again, then confirm.',
    hi: 'वह रकम अब मान्य नहीं है। मुझसे फिर पूछें, फिर पुष्टि करें।',
  }),
  CART_EMPTY: () => ({ en: 'The cart is empty.', hi: 'कार्ट खाली है।' }),
  RESTAURANT_CLOSED: () => ({ en: 'This restaurant has just closed.', hi: 'यह रेस्टोरेंट अभी बंद हो गया है।' }),
  ALLERGEN_BLOCKED: ({ in_cart, who }) => ({
    en: `${in_cart} contains something ${eaters(who)} avoid${isOneGuest(who) ? 's' : ''}. Remove it first.`,
    hi: `${in_cart} में ऐसी चीज़ है जिससे परहेज़ है। पहले उसे हटाएं।`,
  }),
  DIET_BLOCKED: ({ in_cart, who }) => ({
    en: `${in_cart} does not fit the diet of ${eaters(who)}. Remove it first.`,
    hi: `${in_cart} खाने की पसंद से मेल नहीं खाता। पहले उसे हटाएं।`,
  }),
};
const eaters = (who = 'you') => who.replace(/, ([^,]*)$/, ' and $1');
const isOneGuest = (who = 'you') => who !== 'you' && !/,| and /.test(who);

export function orderOutcome(outcome: Outcome, hindi: boolean) {
  if (outcome.status === 'PLACED')
    return hindi ? `आपका ऑर्डर हो गया है: ${outcome.order_id}` : `Your order is placed: ${outcome.order_id}.`;
  if (outcome.code === 'SECOND_CONFIRMATION_REQUIRED') {
    return hindi
      ? `यह ऑर्डर ${rupees(outcome.total)} का है, ₹2,000 से ज़्यादा। ऑर्डर करने के लिए एक बार और "हाँ" कहें।`
      : `This order is ${rupees(outcome.total)}, above ₹2,000. Please say yes once more to place it.`;
  }
  if (outcome.code === 'INTERNAL_ERROR') {
    return hindi
      ? 'मैं आपका ऑर्डर जांच नहीं सका। फिर से "हाँ" कहें: ऑर्डर दो बार नहीं होगा।'
      : 'I could not check your order. Say yes again: it cannot be placed twice.';
  }
  const why = WHY_NOT[outcome.code]?.(outcome) ?? { en: 'Please try again.', hi: 'फिर से कोशिश करें।' };
  return hindi ? `कुछ भी ऑर्डर नहीं हुआ। ${why.hi}` : `Nothing was ordered. ${why.en}`;
}
