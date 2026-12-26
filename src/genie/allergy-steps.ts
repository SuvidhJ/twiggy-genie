// Steps 1 and 2 of a reply: allergies, before anything else sees the message.
import { ALLERGENS } from '../commerce/allergens.ts';
import { closingLines } from './after-model.ts';
import { readAllergies } from './allergy-reader.ts';
import { allergyState, setAllergyState, takeWaiting } from './chat-store.ts';
import { foodPart, plainName, searchIfBlocked } from './gaps.ts';
import { noneWithout, nowAvoiding, whatInstead } from './lines.ts';
import { nudge } from './live.ts';
import { dishesInResult, userText } from './shown-dishes.ts';
import { type Turn, say, showSearch, showStatus } from './turn.ts';
import { allergyAnswer } from './yes-or-no.ts';

/** Returns a note for the model, '' when this message was not about allergies, or null when nothing is left to do. */
export async function handleAllergies(turn: Turn): Promise<string | null> {
  const { chatId, text, hindi } = turn;
  let { named, asking } = await allergyState(chatId);

  if (asking.length) {
    const answer = allergyAnswer(text);
    const others = named.filter(allergen => !asking.includes(allergen));
    if (answer) turn.wanted = userText(turn.past);
    if (answer === 'yes') {
      const inCart = await avoid(turn, asking);
      await setAllergyState(chatId, others);
      await takeWaiting(chatId); // the preview may hold such a dish
      say(turn, nowAvoiding(asking, inCart.out, inCart.left, hindi));
      const blocked = await searchIfBlocked(turn.call, turn.wanted);
      if (blocked) {
        showSearch(turn, blocked.query.trim(), blocked.result);
        const found = dishesInResult(blocked.result); // the best comes first
        const instead = new Map(found.toReversed().map(dish => [plainName(dish.name), dish]));
        say(
          turn,
          noneWithout(asking, found.filter(dish => instead.get(plainName(dish.name)) === dish).slice(0, 3), hindi),
        );
        await showOrder(turn);
        return null;
      }
      return (
        `note: the user is allergic to ${asking.join(', ')}. This is saved and we already told them so; do not repeat it. ` +
        (inCart.out.length ? `We also took ${inCart.out.join(', ')} out of the cart. ` : '') +
        'Carry on with what they asked before, using dishes without it'
      );
    }
    if (answer === 'no') {
      await setAllergyState(chatId, others);
      return `note: the user is not allergic to ${asking.join(', ')}; carry on with their request`;
    }
    await setAllergyState(chatId, named); // they moved on; we ask again if such a dish comes up
  }

  const mentions = await readAllergies(text);
  if (mentions.ask.length) await setAllergyState(chatId, [...named, ...mentions.ask]);
  if (mentions.unknown) return UNKNOWN_ALLERGY;
  if (!mentions.avoid.length) return mentions.ask.length ? justNamed(mentions.ask) : '';
  const { out, left } = await avoid(turn, mentions.avoid);
  if (out.length) await takeWaiting(chatId); // the preview may hold such a dish
  say(turn, nowAvoiding(mentions.avoid, out, left, hindi));
  const saved =
    `note: the user just said they avoid ${mentions.avoid.join(', ')}. This is saved and we already told them so; ` +
    'do not repeat it';
  if (!out.length) return saved;

  // "Wait, I'm allergic to peanuts": the dish is out and the rest stays. A model kept adding things nobody asked for.
  if (await foodPart(text)) return `${saved}. We also took ${out.join(', ')} out of the cart and told them`;
  if (!(await showOrder(turn))) say(turn, whatInstead(hindi));
  return null;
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
