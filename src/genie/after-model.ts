// After the model: what must not depend on it. Its words are made true, what it passed over is said, and the order is
// shown to say yes to.
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { readAllergies } from './allergy-reader.ts';
import type { Answer } from './answer-reader.ts';
import { askFirst } from './ask-first.ts';
import { allergyState, setAllergyState, setWaiting, takeWaiting, waitingCard } from './chat-store.ts';
import { refuses, saidAnotherDish, saidToBeRemoved, withoutOffers } from './follow-through.ts';
import {
  allergyWithoutLabel,
  cannotLeaveOut,
  foodPart,
  foodsNotSold,
  limitIn,
  misstatesOrder,
  namesOtherDishes,
  saysItCannot,
  saysOnlyNow,
  saysItCostsMore,
  saysNoTo,
  wantsItLater,
} from './gaps.ts';
import {
  areYouAllergic,
  askForYes,
  cannotCheck,
  cannotPromise,
  notSold,
  notWhatWasAsked,
  notAdded,
  nothingFound,
  onlyForNow,
  overTheirLimit,
  placeNotFound,
} from './lines.ts';
import { nudge } from './live.ts';
import type { ToolGuard } from './tool-guard.ts';
import { type Turn, readCart, say, show, showStatus } from './turn.ts';
import { yesOrNo } from './yes-or-no.ts';

/**
 * A question about the waiting order leaves it waiting. After a failed change ("yes, but make it two") it must not come
 * back by itself, or the next yes would order the wrong thing.
 */
const IS_QUESTION = /\?\s*$/;
/** The reply already says that something is missing. */
const ADMITS_IT = /\b(?:no|not|none|unavailable|instead|closest|nahin?)\b|n['’]t\b|नहीं/i;

/** "If you’d prefer a plain one instead" is an offer, and admits nothing. */
const admitsIt = (said: string) => ADMITS_IT.test(withoutOffers(said));

type AfterModel = {
  guard: ToolGuard;
  /** What the user has read so far. */
  said: string;
  cartBefore: any;
  /** The message answered an order that was shown, so that order is gone. */
  wasWithdrawn: boolean;
  /** The message was about an allergy, so the order that was shown is gone. It is shown again if nothing replaced it. */
  wasDropped: boolean;
  /** How the small reader understood it. */
  answer: Answer | null;
  hasClaimedAnOrder: boolean;
  /** It asked for the yes itself, which was taken out. */
  hasAskedForYes: boolean;
  /** Its only sentence broke off, so nothing says what the order is. */
  isCut: boolean;
  hasFailed: boolean;
};

export async function afterModel(turn: Turn, reply: AfterModel) {
  const { guard, said, cartBefore, wasWithdrawn, wasDropped, answer, hasClaimedAnOrder, hasFailed } = reply;
  const isFinished = !hasFailed && !turn.isStopped();
  const hasRemoved = isFinished && (await removeWhatItSaid(turn, said, cartBefore?.items ?? []));
  await askAboutRefusal(turn, reply);
  const hasGap = isFinished && (await sayWhatIsMissing(turn, reply));

  // A question leaves the order waiting. When the model says that it is placed, or asks for a yes when nothing waits,
  // the real order is shown, by name.
  const isWaiting = wasWithdrawn && (answer?.kind === 'asks' || IS_QUESTION.test(turn.text));
  const isWrong = hasClaimedAnOrder || (reply.hasAskedForYes && !(await waitingCard(turn.chatId)));
  const isClaimed = isWrong && (!wasWithdrawn || answer !== null);
  // After a search it comes back too, unless the reply asks something: a yes must not have two meanings.
  const hasChanged = guard.hasTriedToAdd || guard.hasTakenOut || (guard.hasActed && said.includes('?'));
  const isUnchanged = (isWaiting || isClaimed) && !hasChanged && cartBefore?.items.length > 0;
  const isMissing = wasDropped && !(await waitingCard(turn.chatId));
  await closingLines(turn, {
    said,
    nameDishes: isWrong || reply.isCut,
    needsPreview: !hasFailed && (guard.needsPreview || hasRemoved || isUnchanged || isMissing),
    isSomethingElse: !hasGap && guard.hasAdded && !admitsIt(said) && (await isSomethingElse(turn, reply)),
  });
}

/**
 * It refused a dish because of an allergy the user never confirmed: "prawns trigger my asthma. Prawn curry for my
 * friend". That is for the user to answer.
 */
async function askAboutRefusal({ chatId, text }: Turn, { guard, said }: AfterModel) {
  if (guard.hasTriedToAdd || guard.hasTakenOut || !refuses(said)) return;
  const { ask } = await readAllergies(text);
  const { named, asking } = await allergyState(chatId);
  if (ask.length && !asking.length) await setAllergyState(chatId, named, ask);
}

/** Says what we do not have, cannot check or cannot do, when the model did not. True: they asked for a food we lack. */
async function sayWhatIsMissing(turn: Turn, { guard, said }: AfterModel): Promise<boolean> {
  const { text, hindi } = turn;
  const isSilent = !guard.hasAdded && !admitsIt(said);
  const missing = yesOrNo(text) === 'other' ? await foodsNotSold(text, guard.notUnderstood) : [];
  const unsaid = missing.filter(food => !saysNoTo(said, food));
  if (guard.noSuchPlace && isSilent) say(turn, placeNotFound(hindi));
  if (unsaid.length) say(turn, notSold(unsaid, hindi));
  else if (guard.hasSearched && !guard.hasFound && !guard.noSuchPlace && isSilent) say(turn, nothingFound(hindi));

  const unlabelled = allergyWithoutLabel(text);
  if (unlabelled && !unlabelled.split(', ').every(food => saysItCannot(said, food)))
    say(turn, cannotCheck(unlabelled, hindi));
  const wanted = (await cannotLeaveOut(text)).filter(food => !saysItCannot(said, food));
  if (wanted.length && guard.hasAdded) say(turn, cannotPromise(wanted, hindi));
  const limit = guard.hasAdded && !admitsIt(said) && !saysItCostsMore(said) ? await limitIn(text) : undefined;
  if (limit && (await readCart(turn))?.total > limit) {
    const { total_matches } = await turn.call('search_restaurants', { query: text }); // it reads the limit too
    say(turn, overTheirLimit(limit, total_matches === 0, hindi));
  }
  if (guard.hasAdded && wantsItLater(text) && !saysOnlyNow(said)) say(turn, onlyForNow(hindi));
  return missing.length > 0;
}

/** The first dish of an order is not what they asked for: their place is unknown, or no search found their dish. */
async function isSomethingElse(turn: Turn, { guard, cartBefore }: AfterModel) {
  if (guard.noSuchPlace) return true;
  if (cartBefore?.items.length) return false;
  const { terms } = readQuery((await foodPart(turn.wanted)) ?? '', await menuVocabulary());
  const added: string[] = ((await readCart(turn))?.items ?? []).map(({ name }: { name: string }) => name.toLowerCase());
  if (terms.length && added.some(name => terms.every(term => name.includes(term)))) return false; // it is that very dish
  return (guard.hasSearched && !guard.hasFound) || isNotSold(turn);
}

/** "I added the idli and removed the dosa", and the dosa is still there: then it goes. */
async function removeWhatItSaid(turn: Turn, said: string, before: { dish_id: string; name: string }[]) {
  const now: any[] = (await readCart(turn))?.items ?? [];
  const isThere = (dish: { dish_id: string }) => now.some(item => item.dish_id === dish.dish_id && !item.added_by);
  if (!now.some(item => !before.some(({ dish_id }) => dish_id === item.dish_id)) && !/\bremoved\b/i.test(said))
    return false;
  let hasRemoved = false;
  for (const { dish_id } of saidToBeRemoved(said, before).filter(isThere)) {
    if ((await turn.call('update_cart', { dish_id, quantity: 0 })).code) continue;
    turn.writer.write({ type: 'data-step', data: { tool: 'update_cart', outcome: 'done' } });
    await takeWaiting(turn.chatId); // a preview may hold the dish; a new one is made below
    nudge(turn.userId);
    hasRemoved = true;
  }
  return hasRemoved;
}

/** Asks the search itself about the user's own words: all of them, for the limits, and the part that names the food. */
async function isNotSold({ call, wanted }: Turn) {
  const { terms, understood } = readQuery(wanted, await menuVocabulary());
  if (!terms.length && !understood.cuisine) return false; // "It's fine" names no food
  for (const query of new Set([wanted, (await foodPart(wanted)) ?? wanted])) {
    if (SEVERAL.test(query)) continue; // "dal and naan" is two dishes, which no single dish matches
    if ((await call('search_restaurants', { query })).total_matches === 0) return true;
  }
  return false;
}
const SEVERAL = /\b(?:and|with|aur|plus)\b|[,&+]|और/i;

type Closing = {
  /** What the model wrote. When it names other dishes than the order has, the app names the right ones. */
  said?: string;
  /** Name them in any case. */
  nameDishes?: boolean;
  needsPreview: boolean;
  /** The dish chosen is not what the user asked for, and the model did not say so. */
  isSomethingElse?: boolean;
};

/**
 * What must not depend on the model: the question about an allergy, when a tool call was held back for it, or else
 * the order to say yes to; and the true state of the cart.
 */
export async function closingLines(turn: Turn, reply: Closing) {
  const canPreview = reply.needsPreview && !turn.isStopped();
  let { asking } = await allergyState(turn.chatId);
  if (canPreview && !asking.length) asking = await askFirst(turn.chatId, turn.call);
  if (asking.length) {
    say(turn, areYouAllergic(asking, turn.hindi));
    show(turn, 'data-ask', asking);
  } else {
    if (canPreview) await previewForModel(turn);
    const card = await waitingCard(turn.chatId);
    if (card) {
      const said = reply.said ?? '';
      const names = card.items.map(({ name }) => name);
      const isMisnamed =
        reply.nameDishes ||
        misstatesOrder(
          said,
          card.total,
          card.items.map(({ quantity }) => quantity),
        ) ||
        (await saidAnotherDish(said, names)) ||
        (await namesOtherDishes(said, names));
      const dishes = isMisnamed ? card.items.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ') : '';
      say(turn, (reply.isSomethingElse ? notWhatWasAsked(turn.hindi) : '') + askForYes(card.total, turn.hindi, dishes));
    } else if (reply.said) {
      const inCart = ((await readCart(turn))?.items ?? []).map(({ name }: { name: string }) => name);
      if (await saidAnotherDish(reply.said, inCart)) say(turn, notAdded(turn.hindi));
    }
  }
  await showStatus(turn);
}

/** The model changed the cart and stopped there. */
async function previewForModel(turn: Turn) {
  const preview = await turn.call('preview_order');
  if (!preview.confirmation_id) return;
  await setWaiting(turn.chatId, preview.confirmation_id);
  turn.writer.write({ type: 'data-step', data: { tool: 'preview_order', outcome: 'ready' } });
  show(turn, 'data-confirm', await waitingCard(turn.chatId));
}
