// Ask or act: a hint for the model when a message does not say what food is wanted. The model still decides.
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';

/** Points at something said before. */
const POINTS =
  /\b(it|that|this|them|those|same|another|(?:first|second|third|last|other) one|one more|two more|wahi|usko|iska|double|remove|hatao)\b/i;
/** Picks from a list Genie has shown. */
const PICKS =
  /\b(first|second|third|last|pehl[aei]|dusr[aei]|doosr[aei]|teesr[aei]|option|number|cheaper|cheapest|[1-5]|both|all three)\b|पहल|दूसर|तीसर/i;
/** Clear enough without naming a dish. */
const CLEAR = /\b(usual|cheapest|sasta|fastest|jaldi|popular|breakfast|nashta|in my cart)\b/i;
/** A restaurant's name ends in its number: "Spice House 7". */
const RESTAURANT = /\b[a-z]+ [a-z]+ \d+\b/i;

export type Situation = { inCart: number; shown: number; genieJustAsked: boolean };

export async function shouldAsk(message: string, { inCart, shown, genieJustAsked }: Situation): Promise<boolean> {
  if (genieJustAsked) return false; // this message is the answer
  const { terms, understood } = readQuery(message, await menuVocabulary());
  const { avoid: _, cannot_check: __, city: ___, ...wishes } = understood;
  if (terms.length || Object.keys(wishes).length || RESTAURANT.test(message) || CLEAR.test(message)) return false;
  if (shown && PICKS.test(message)) return false;
  if (!POINTS.test(message)) return true;
  const onlyOneMeant = inCart === 1 || (inCart === 0 && shown === 1);
  return !onlyOneMeant;
}

/** A plain request, such as "jain food, gluten free". A question may have an answer that needs no menu. */
export async function namesFood(message: string): Promise<boolean> {
  const { terms, understood } = readQuery(message, await menuVocabulary());
  return !message.includes('?') && (terms.length > 0 || Boolean(understood.cuisine ?? understood.jain));
}
