// Step 3 of a reply: the answer to an order that was shown. A plain yes or no needs no model.
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { closingLines } from './after-model.ts';
import { type Answer, readAnswer } from './answer-reader.ts';
import { takeWaiting, waitingCard } from './chat-store.ts';
import { confirmOrder, confirmParts } from './confirm.ts';
import { nothingOrdered, nowPortions, onlyAfterYes } from './lines.ts';
import { nudge } from './live.ts';
import { models as configuredModels } from './model.ts';
import { type Turn, readCart, say, show, showStatus } from './turn.ts';
import { yesOrNo } from './yes-or-no.ts';

export const NOT_A_YES =
  'note: the user was just shown the order, and this message answers it. It is not a plain yes, so nothing was ordered. ' +
  'Change the cart as they ask, or answer their question';

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
};
const MAKE_IT =
  /^\W*(ek|do|teen|chaa?r|paanch)(?: plates?| portions?)? ka?r(?: do| dena| dijiye| dijiyega| de)?(?: please| bhai| ji| na)*\W*$/i;
const MAKE_IT_HINDI = /^\s*(एक|दो|तीन|चार|पांच|पाँच)(?: प्लेट)? कर (?:दो|दीजिए|दीजिये|देना)[\s।.!]*$/;

/** What the small reader can settle without the model: other portions, and agreement that is not a plain yes. */
export async function answerToOrder(turn: Turn, signal: AbortSignal): Promise<Answer | 'done' | null> {
  const items = ((await readCart(turn))?.items ?? []).filter((item: any) => !item.added_by);
  if (!items.length) return null;
  const { backup } = turn.models ?? configuredModels();
  const answer = await readAnswer(turn.text, items, {
    model: backup,
    signal,
    messageMetadata: turn.messageMetadata,
    write: chunk => turn.writer.write(chunk as any),
  });
  if (answer?.kind === 'agrees') say(turn, onlyAfterYes(turn.hindi));
  else if (answer?.kind !== 'portions' || !(await changePortions(turn, answer.item, answer.quantity))) return answer;
  await closingLines(turn, { needsPreview: true });
  return 'done';
}

async function changePortions(turn: Turn, { dish_id, name }: { dish_id: string; name: string }, quantity: number) {
  const cart = await turn.call('update_cart', { dish_id, quantity });
  if (cart.code) return false;
  turn.writer.write({ type: 'data-step', data: { tool: 'update_cart', outcome: 'done' } });
  say(turn, nowPortions(quantity, name));
  nudge(turn.userId);
  return true;
}

/** "Do kar do" is "make it two". Models read the first "do" as English, so with one dish in the cart we do it. */
export async function setPortions(turn: Turn): Promise<boolean> {
  const number = (MAKE_IT.exec(turn.text) ?? MAKE_IT_HINDI.exec(turn.text))?.[1]?.toLowerCase() ?? '';
  const quantity = HINDI_NUMBERS[number];
  const items = (await readCart(turn))?.items ?? [];
  if (!quantity || items.length !== 1 || items[0].added_by) return false;
  return changePortions(turn, items[0], quantity);
}

/** After a plain yes or no there is nothing left for the model. Anything else drops the preview. */
export async function handleWaitingPreview(
  turn: Turn,
  wasAboutAllergies: boolean,
): Promise<'none' | 'answered' | 'withdrawn' | 'dropped'> {
  const waiting = await takeWaiting(turn.chatId);
  if (!waiting) return 'none';
  if (wasAboutAllergies) return 'dropped';
  const answer = yesOrNo(turn.text);
  if (answer === 'other') return 'withdrawn';

  if (answer === 'no') {
    say(turn, nothingOrdered(turn.hindi));
    await showStatus(turn);
    return 'answered';
  }
  const outcome = await confirmOrder(turn.call, turn.chatId, waiting.id, waiting.step);
  for (const part of confirmParts(outcome, turn.hindi)) {
    if (part.type === 'text') say(turn, part.text);
    else turn.writer.write(part as any);
  }
  show(turn, 'data-confirm', await waitingCard(turn.chatId));
  nudge(turn.userId);
  if (outcome.status !== 'PLACED') await showStatus(turn);
  return 'answered';
}

/** "Do idli" is "two idlis". Models read this "do" as English. */
export async function hindiPortions(text: string) {
  const vocabulary = await menuVocabulary();
  const counts = [...text.matchAll(/\b(ek|do|teen|chaa?r|paanch)(?: plates?)? (\p{L}+)/giu)].filter(
    ([, , word]) => readQuery(word!, vocabulary).terms.length,
  );
  if (!counts.length) return '';
  const said = counts.map(([words, number]) => `"${words}" means ${HINDI_NUMBERS[number!.toLowerCase()]} portions`);
  return `note: ${said.join('; ')}`;
}
