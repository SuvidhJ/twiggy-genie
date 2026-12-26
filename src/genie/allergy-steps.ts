// Steps 1 and 2 of a reply: allergies, before anything else sees the message.
import { ALLERGENS } from '../commerce/allergens.ts';
import { readAllergies } from './allergy-reader.ts';
import { allergyState, setAllergyState, takeWaiting } from './chat-store.ts';
import { nowAvoiding } from './lines.ts';
import { nudge } from './live.ts';
import { userText } from './shown-dishes.ts';
import { type Turn, say } from './turn.ts';
import { allergyAnswer } from './yes-or-no.ts';

/** Returns a note for the model, or '' when this message was not about allergies. */
export async function handleAllergies(turn: Turn): Promise<string> {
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
      say(
        turn,
        nowAvoiding(
          asking,
          inCart.map(dish => dish.name),
          hindi,
        ),
      );
      return (
        `note: the user is allergic to ${asking.join(', ')}. This is saved and we already told them so; do not repeat it. ` +
        (inCart.length ? `Not allowed now, still in the cart: ${list(inCart)}. ` : '') +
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
  const inCart = await avoid(turn, mentions.avoid);
  return (
    `note: the user just said they avoid ${mentions.avoid.join(', ')}; this is already saved` +
    (inCart.length
      ? `. In the cart but not allowed now: ${list(inCart)}. Remove it, tell the user, and offer another dish`
      : '')
  );
}

const justNamed = (allergens: string[]) =>
  `note: the user named ${allergens.join(', ')}, and did not say that they are allergic. If they want such a dish, ` +
  'for themselves or a friend, do not refuse and do not ask: call add_to_cart, and the app asks them about it';

const UNKNOWN_ALLERGY =
  `note: if the user just named an allergy, our menus have no label for it. Our labels are only ${ALLERGENS.join(', ')}. ` +
  'Say that you cannot check for it, and never call a dish free of it';

type Dish = { dish_id: string; name: string };
const list = (dishes: Dish[]) => dishes.map(dish => `${dish.name} (${dish.dish_id})`).join(', ');

/** Saves them and returns the dishes in the cart that now break the rule. */
async function avoid(turn: Turn, allergens: string[]): Promise<Dish[]> {
  const inCart = new Map<string, Dish>();
  for (const allergen of allergens) {
    const result = await turn.call('avoid_allergen', { allergen });
    turn.writer.write({ type: 'data-step', data: { tool: 'avoid_allergen', outcome: allergen } });
    for (const dish of result.cart_conflicts ?? []) inCart.set(dish.dish_id, dish);
  }
  nudge(turn.userId); // the page shows what is avoided
  return [...inCart.values()];
}
