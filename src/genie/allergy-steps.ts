// Steps 1 and 2 of a reply: allergies, before anything else sees the message.
import { ALLERGENS, allergensIn } from '../commerce/allergens.ts';
import { closingLines } from './after-model.ts';
import { askFirst } from './ask-first.ts';
import { type Mentions, readAllergies } from './allergy-reader.ts';
import { allergyState, setAllergyState, takeWaiting } from './chat-store.ts';
import { allergyWithoutLabel, foodPart, plainName, searchIfBlocked } from './gaps.ts';
import { cannotCheck, noneWithout, nowAvoiding, whatInstead } from './lines.ts';
import { nudge } from './live.ts';
import { dishesInResult, userText } from './shown-dishes.ts';
import { type Turn, say, showSearch, showStatus } from './turn.ts';
import { allergyAnswer, yesOrNo } from './yes-or-no.ts';

/** Returns a note for the model, '' when this message was not about allergies, or null when nothing is left to do. */
export async function handleAllergies(turn: Turn): Promise<string | null> {
  const { chatId, text, hindi } = turn;
  const { named, asking } = await allergyState(chatId);
  const mentions = await readAllergies(text);

  if (asking.length) {
    const answer = answerAbout(aboutIt(text, asking), mentions);
    const others = named.filter(allergen => !asking.includes(allergen));
    if (answer !== 'other') turn.wanted = userText(turn.past);
    if (answer === 'yes') {
      const allergens = [...new Set([...asking, ...mentions.avoid])]; // "yes, and to milk too"
      const inCart = await avoid(turn, allergens);
      await setAllergyState(chatId, [...others, ...mentions.ask.filter(allergen => !asking.includes(allergen))]);
      await takeWaiting(chatId); // the preview may hold such a dish
      say(turn, nowAvoiding(allergens, inCart.out, inCart.left, hindi));
      const blocked = await searchIfBlocked(turn.call, turn.wanted);
      if (blocked) {
        showSearch(turn, blocked.query.trim(), blocked.result);
        const found = dishesInResult(blocked.result); // the best comes first
        const instead = new Map(found.toReversed().map(dish => [plainName(dish.name), dish]));
        say(
          turn,
          noneWithout(allergens, found.filter(dish => instead.get(plainName(dish.name)) === dish).slice(0, 3), hindi),
        );
        await showOrder(turn);
        return null;
      }
      return (
        `note: the user is allergic to ${allergens.join(', ')}. This is saved and we already told them so; do not repeat it. ` +
        (inCart.out.length ? `We also took ${inCart.out.join(', ')} out of the cart. ` : '') +
        'Carry on with what they asked before, using dishes without it'
      );
    }
    if (answer === 'no') {
      await setAllergyState(chatId, others);
      return `note: the user is not allergic to ${asking.join(', ')}; carry on with their request`;
    }
    if (yesOrNo(text) === 'yes') await takeWaiting(chatId); // "ok" answers our question, so it cannot place an order
    await setAllergyState(chatId, named); // they moved on; we ask again if such a dish comes up
  }

  if (mentions.ask.length) await setAllergyState(chatId, [...named, ...mentions.ask]);
  if (mentions.unknown) return UNKNOWN_ALLERGY;
  if (!mentions.avoid.length) {
    if (!mentions.ask.length) return '';
    // "No peanuts please", said about a cart with such a dish and nothing else: the question comes now.
    const isAll = !text.includes('?') && !(await foodPart(text));
    if (!isAll || !(await askFirst(chatId, turn.call)).length) return justNamed(mentions.ask);
    await takeWaiting(chatId);
    await closingLines(turn, { needsPreview: false });
    return null;
  }
  const { out, left } = await avoid(turn, mentions.avoid);
  if (out.length) await takeWaiting(chatId); // the preview may hold such a dish
  say(turn, nowAvoiding(mentions.avoid, out, left, hindi));
  const saved =
    `note: the user just said they avoid ${mentions.avoid.join(', ')}. This is saved and we already told them so; ` +
    'do not repeat it';
  if (!out.length) return saved;

  // "Wait, I'm allergic to peanuts": the dish is out and the rest stays. A model kept adding things nobody asked for.
  if (await foodPart(text)) return `${saved}. We also took ${out.join(', ')} out of the cart and told them`;
  const unlabelled = allergyWithoutLabel(text);
  if (unlabelled) say(turn, cannotCheck(unlabelled, hindi));
  if (!(await showOrder(turn))) say(turn, whatInstead(hindi));
  return null;
}

const STARTS_WITH_YES = /^\W*(?:y|yes|yeah|yep|yup|haa?n?|ji)\b|^\s*(?:हाँ|हां|जी)(?![\p{L}\p{M}])/iu;
const DENIES = /\b(?:no|not|nope|never|nahin?|(?:do|does|did|is|wo)n['’]?t)\b|नहीं/iu;
const CAN_EAT = /\bcan (?:eat|have)\b|\b(?:fine|okay?|not|nahin?)\b|नहीं/iu;

/** "No, I'm not allergic to peanuts" is "to it", when it names all that we asked about. */
function aboutIt(text: string, asking: string[]) {
  const named = new Set<string>();
  const short = text.replace(/\bto ((?:the )?[a-z]+(?:(?:,| and| or) [a-z]+)*)/gi, (whole, foods: string) => {
    const words = foods.toLowerCase().split(/\W+/);
    const found = words.flatMap(allergensIn);
    if (!found.length || found.some(name => !asking.includes(name))) return whole;
    found.forEach(name => named.add(name));
    return 'to it';
  });
  return asking.every(name => named.has(name)) ? short : text;
}

/**
 * "Yes, I am allergic to it", "it makes me sick", "yes, and to milk too". A yes too many costs a dish; a no too many
 * could cost far more, so a no is only one of the plain sentences that `allergyAnswer` knows.
 */
function answerAbout(text: string, mentions: Mentions) {
  const answer = allergyAnswer(text);
  if (answer !== 'other' || text.includes('?')) return answer;
  const isIllness = mentions.unknown && !allergyWithoutLabel(text) && !DENIES.test(text);
  const isYesAndMore =
    STARTS_WITH_YES.test(text) && mentions.avoid.length + mentions.ask.length > 0 && !CAN_EAT.test(text);
  return isIllness || isYesAndMore ? 'yes' : 'other';
}

/** What is left in the cart, to say yes to. False when nothing is. */
async function showOrder(turn: Turn) {
  const hasItems = (await turn.call('view_cart')).items?.length > 0;
  if (hasItems) await closingLines(turn, { needsPreview: true });
  else await showStatus(turn);
  return hasItems;
}

const justNamed = (allergens: string[]) =>
  `note: the user named ${allergens.join(', ')}, and did not say that they are allergic. If they want such a dish, ` +
  'for themselves or a friend, do not refuse and do not ask: call add_to_cart, and the app asks them about it';

const UNKNOWN_ALLERGY =
  `note: if the user just named an allergy, our menus have no label for it. Our labels are only ${ALLERGENS.join(', ')}. ` +
  'Say that you cannot check for it, and never call a dish free of it';

/** Saves them, and takes the dishes that now break the rule out of the cart. A friend's dish is theirs to change. */
async function avoid(turn: Turn, allergens: string[]) {
  const conflicts = new Map<string, string>();
  for (const allergen of allergens) {
    const result = await turn.call('avoid_allergen', { allergen });
    turn.writer.write({ type: 'data-step', data: { tool: 'avoid_allergen', outcome: allergen } });
    for (const { dish_id, name } of result.cart_conflicts ?? []) conflicts.set(dish_id, name);
  }
  const out: string[] = [];
  const left: string[] = [];
  for (const [dish_id, name] of conflicts) {
    const isOut = !(await turn.call('update_cart', { dish_id, quantity: 0 })).code;
    if (isOut) turn.writer.write({ type: 'data-step', data: { tool: 'update_cart', outcome: 'done' } });
    (isOut ? out : left).push(name);
  }
  nudge(turn.userId); // the page shows what is avoided
  return { out, left };
}
