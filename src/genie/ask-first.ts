// "No peanuts please" may be taste or an allergy. The first dish with peanuts brings the question, before it can be
// ordered, whoever makes the order: the model or our own code.
import { db } from '../db.ts';
import { allergyState, setAllergyState } from './chat-store.ts';
import type { CallTool } from './types.ts';

/** The allergens the user named that are in this dish, or else in the cart. The chat then waits for their answer. */
export async function askFirst(chatId: string, call: CallTool, dishId?: string): Promise<string[]> {
  const { named } = await allergyState(chatId);
  if (!named.length) return [];
  const dishes = dishId
    ? [dishId]
    : ((await call('view_cart')).items ?? [])
        .filter((item: any) => !item.added_by || item.to_share)
        .map((item: any) => item.dish_id);
  const [{ found }] = (await db.query(
    `select array(select distinct allergen from dishes d, unnest($2::text[]) allergen
      where d.id = any($1) and has_allergen(d.allergens, d.name, array[allergen]) order by allergen) as found`,
    [dishes, named],
  )) as [{ found: string[] }];
  if (found.length) await setAllergyState(chatId, named, found);
  return found;
}
