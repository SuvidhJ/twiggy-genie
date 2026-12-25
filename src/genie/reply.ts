// One reply from Genie, start to finish. The order of the steps is the design:
//   1. the answer to an open allergy question   2. allergies in the new message
//   3. a yes or no to a waiting preview         4. only then the model
// Steps 1 to 3 are plain code, so they work the same whatever the model does, and even when it is down.
import {
  type UIMessageStreamWriter,
  convertToModelMessages,
  createUIMessageStream,
  generateId,
  isStepCount,
  streamText,
  toUIMessageStream,
} from 'ai';
import { ALLERGENS } from '../commerce/allergens.ts';
import { readQuery } from '../commerce/read-query.ts';
import { menuVocabulary } from '../commerce/search.ts';
import { type Answer, readAnswer } from './answer-reader.ts';
import { shouldAsk } from './ask-hint.ts';
import { readAllergies } from './allergy-reader.ts';
import {
  RENEW_BUSY_EVERY,
  allergyState,
  finishReply,
  setAllergyState,
  stayBusy,
  setWaiting,
  takeWaiting,
  waitingCard,
} from './chat-store.ts';
import { addWhatItSaid, meantToAdd, refuses, saidToBeRemoved } from './follow-through.ts';
import {
  allergyWithoutLabel,
  cannotLeaveOut,
  foodsNotSold,
  namesAnotherTotal,
  namesOtherDishes,
  saysItCannot,
  saysNoTo,
} from './gaps.ts';
import { confirmOrder, confirmParts } from './confirm.ts';
import { mayUseModel } from './daily-limit.ts';
import { factsFor, isOnItsWay } from './facts.ts';
import {
  type Trouble,
  areYouAllergic,
  askForYes,
  cannotCheck,
  cannotPromise,
  insteadOfUntrue,
  isHindi,
  limitReached,
  modelTrouble,
  notSold,
  notWhatWasAsked,
  placeNotFound,
  nothingFound,
  nothingOrdered,
  nowAvoiding,
  nowPortions,
  onlyAfterYes,
  statusLine,
} from './lines.ts';
import { nudge } from './live.ts';
import { connectAs } from './mcp-client.ts';
import { type Models, costOf, models as configuredModels, troubleFrom } from './model.ts';
import { PROMPT } from './prompt.ts';
import { guardReply } from './reply-guard.ts';
import { dishesLastShown, genieJustAsked, userText } from './shown-dishes.ts';
import { KnownPrices, onlyTrue } from './truth-filter.ts';
import { ToolGuard } from './tool-guard.ts';
import type { CallTool, GenieMessage, Spent } from './types.ts';
import { allergyAnswer, yesOrNo } from './yes-or-no.ts';

const MOST_STEPS = 8;
const TURNS_SENT = 12;
const TIME = {
  totalMs: 60_000,
  firstChunkMs: Number(process.env.FIRST_CHUNK_MS ?? 20_000),
  chunkMs: Number(process.env.CHUNK_MS ?? 15_000),
};

export type Request = {
  userId: string;
  chatId: string;
  /** The whole chat, ending with the new message. */
  history: GenieMessage[];
  /** The caller's network address, for the daily limit. */
  address: string;
  models?: Models;
};
type Writer = UIMessageStreamWriter<GenieMessage>;
type Turn = Request & {
  text: string;
  past: GenieMessage[];
  hindi: boolean;
  writer: Writer;
  call: CallTool;
  isStopped: () => boolean;
  /** Adds up what every model call of this reply costs. */
  messageMetadata: ReturnType<typeof countSpending>;
};

// ---------- Stop

const running: Map<string, AbortController> = ((globalThis as any).twiggyReplies ??= new Map());
/** Closing the page does not stop a reply; this does. */
export const stopReply = (chatId: string) => running.get(chatId)?.abort();

// ---------- The reply

export function streamReply(request: Request) {
  const { chatId, userId, history } = request;
  const stop = new AbortController();
  running.set(chatId, stop);
  const heartbeat = setInterval(() => stayBusy(chatId), RENEW_BUSY_EVERY);
  let connection: Awaited<ReturnType<typeof connectAs>> | undefined;

  return createUIMessageStream<GenieMessage>({
    generateId,
    onError: error => {
      console.error('reply failed:', error);
      return 'failed';
    },
    onEnd: async ({ responseMessage }) => {
      clearInterval(heartbeat);
      if (running.get(chatId) === stop) running.delete(chatId);
      try {
        await finishReply(chatId, responseMessage.parts.length ? closeOpenCalls(responseMessage) : null);
      } finally {
        await connection?.close();
      }
    },
    execute: async ({ writer }) => {
      writer.write({ type: 'start' }); // carries the message id, so it must come before any part
      connection = await connectAs(userId);
      const text = userText(history);
      const past = history.slice(0, -1);
      const turn: Turn = {
        ...request,
        text,
        past,
        hindi: wantsHindi(text, past),
        writer,
        call: connection.call,
        isStopped: () => stop.signal.aborted,
        messageMetadata: countSpending(),
      };
      // Any message takes the old buttons away.
      show(turn, 'data-confirm', null);
      show(turn, 'data-ask', null);

      const allergyNote = await handleAllergies(turn);
      const preview = await handleWaitingPreview(turn, allergyNote !== '');
      if (preview === 'answered') return;
      if (!(await mayUseModel(userId, request.address))) {
        say(turn, limitReached(turn.hindi));
        return showStatus(turn);
      }
      const wasWithdrawn = preview === 'withdrawn';
      if (wasWithdrawn && (await setPortions(turn))) return closingLines(turn, { needsPreview: true });
      const answer = wasWithdrawn ? await answerToOrder(turn, stop.signal) : null;
      if (answer === 'done') return;
      const note = allergyNote || (wasWithdrawn ? NOT_A_YES : '');
      await askModel(turn, await connection.tools(), { note, wasWithdrawn, answer }, stop.signal);
    },
  });
}

/** A button or a short "ok" says nothing about language, so then the message before it decides. */
const wantsHindi = (text: string, past: GenieMessage[]) =>
  isHindi(text) || (/^[\x00-\x7f’₹]{1,14}$/.test(text) && isHindi(userText(past)));

function say({ writer }: Turn, text: string) {
  const id = generateId();
  writer.write({ type: 'text-start', id });
  writer.write({ type: 'text-delta', id, delta: text });
  writer.write({ type: 'text-end', id });
}
/** Buttons go to the page only. After a reload they come from the database. */
const show = ({ writer }: Turn, type: 'data-confirm' | 'data-ask', data: any) =>
  writer.write({ type, data, transient: true });
const readCart = ({ call }: Turn) =>
  call('view_cart').then(
    cart => (cart.code ? null : (cart as any)),
    () => null,
  );
async function showStatus(turn: Turn) {
  const [cart, order] = await Promise.all([readCart(turn), turn.call('track_order').catch(() => ({}))]);
  turn.writer.write({ type: 'data-status', data: statusLine(cart, order) });
}

// ---------- Steps 1 and 2: allergies

/** Returns a note for the model, or '' when this message was not about allergies. */
async function handleAllergies(turn: Turn): Promise<string> {
  const { chatId, text, hindi } = turn;
  let { named, asking } = await allergyState(chatId);

  if (asking.length) {
    const answer = allergyAnswer(text);
    const others = named.filter(allergen => !asking.includes(allergen));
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

// ---------- Step 3: yes or no

const NOT_A_YES =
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
async function answerToOrder(turn: Turn, signal: AbortSignal): Promise<Answer | 'done' | null> {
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
async function setPortions(turn: Turn): Promise<boolean> {
  const number = (MAKE_IT.exec(turn.text) ?? MAKE_IT_HINDI.exec(turn.text))?.[1]?.toLowerCase() ?? '';
  const quantity = HINDI_NUMBERS[number];
  const items = (await readCart(turn))?.items ?? [];
  if (!quantity || items.length !== 1 || items[0].added_by) return false;
  return changePortions(turn, items[0], quantity);
}

/** After a plain yes or no there is nothing left for the model. Anything else drops the preview. */
async function handleWaitingPreview(
  turn: Turn,
  wasAboutAllergies: boolean,
): Promise<'none' | 'answered' | 'withdrawn'> {
  const waiting = await takeWaiting(turn.chatId);
  if (!waiting || wasAboutAllergies) return 'none';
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

// ---------- Step 4: the model

/**
 * A question about the waiting order leaves it waiting. After a failed change ("yes, but make it two") it must not come
 * back by itself, or the next yes would order the wrong thing.
 */
const IS_QUESTION = /\?\s*$/;
/** The reply already says that something is missing. */
const ADMITS_IT = /\b(?:no|not|none|unavailable|instead|closest|nahin?)\b|n['’]t\b|नहीं/i;

async function askModel(
  turn: Turn,
  tools: Parameters<ToolGuard['wrap']>[0],
  { note, wasWithdrawn, answer }: { note: string; wasWithdrawn: boolean; answer: Answer | null },
  signal: AbortSignal,
) {
  const { chatId, userId, call, writer, hindi, messageMetadata } = turn;
  const { main, backup } = turn.models ?? configuredModels();
  const [cartBefore, order] = await Promise.all([readCart(turn), turn.call('track_order')]);
  const context = await contextFor(turn, cartBefore, order, note);
  const guard = new ToolGuard({
    chatId,
    text: turn.text,
    allText: turn.history.flatMap(message => (message.role === 'user' ? [userText([message])] : [])).join('\n'),
    priceInCart: Math.max(0, ...(cartBefore?.items ?? []).map((item: any) => item.price)),
    call,
    isStopped: turn.isStopped,
    onPreview: async () => show(turn, 'data-confirm', await waitingCard(chatId)),
    onCartChange: () => nudge(userId),
  });

  const request = {
    tools: guard.wrap(tools),
    instructions: `${PROMPT}\n\n${context}`,
    messages: await convertToModelMessages(lastTurns(turn.history).map(closeOpenCalls)),
  };
  const result = streamText({
    ...request,
    model: main,
    stopWhen: isStepCount(MOST_STEPS),
    prepareStep: ({ steps }) => {
      const failedCalls = steps.flatMap(step => step.content).filter(part => part.type === 'tool-error').length;
      return guard.badCalls + failedCalls >= 2 ? { model: backup } : undefined;
    },
    temperature: 0,
    maxOutputTokens: 2000, // our limit per minute is charged for the longest possible answer
    maxRetries: 2,
    timeout: TIME,
    abortSignal: signal,
    onError: ({ error }) => console.error('model:', String((error as any)?.message ?? error).slice(0, 300)),
  });

  const prices = new KnownPrices();
  prices.learn(context);
  for (const message of turn.history) {
    if (message.role === 'user') prices.learnFromUser(userText([message]));
    else prices.learn(message.parts);
  }
  let hasClaimedAnOrder = false;
  const fromModel = onlyTrue(
    toUIMessageStream({
      stream: result.stream,
      sendStart: false,
      sendReasoning: false,
      messageMetadata,
      onError: troubleFrom,
    }),
    {
      prices,
      hasOrder: isOnItsWay(order),
      instead: why => insteadOfUntrue(why, hindi),
      onFalseOrder: () => (hasClaimedAnOrder = true),
    },
  );
  let hasFailed = false;
  const explain = async (why: Trouble) => {
    hasFailed = true;
    const cart = await readCart(turn);
    return modelTrouble(why, cart, JSON.stringify(cart) !== JSON.stringify(cartBefore), hindi);
  };
  let said = '';
  for await (const chunk of guardReply(fromModel, { explain, isStopped: turn.isStopped })) {
    if (chunk.type === 'text-delta') said += chunk.delta;
    if (chunk.type === 'finish') {
      // Our calls and lines go in before the end mark.
      if (guard.hasFound && !guard.hasTriedToAdd && !hasFailed && !turn.isStopped() && meantToAdd(said, turn.text)) {
        const messages = [...request.messages, ...(await result.responseMessages)];
        for await (const extra of addWhatItSaid({ ...request, model: backup, messages, signal, messageMetadata }))
          writer.write(extra as any);
      }
      const hasRemoved =
        !hasFailed && !turn.isStopped() && (await removeWhatItSaid(turn, said, cartBefore?.items ?? []));
      // A question leaves the order waiting. When the model says that it is placed, the real order is shown, by name.
      const isStillWanted =
        answer?.kind === 'asks' ||
        IS_QUESTION.test(turn.text) ||
        (hasClaimedAnOrder && (!wasWithdrawn || answer !== null));
      const isUnchanged =
        isStillWanted && (wasWithdrawn || hasClaimedAnOrder) && !guard.hasActed && cartBefore?.items.length > 0;
      // It refused a dish because of an allergy the user never confirmed: "prawns trigger my asthma. Prawn curry for my
      // friend". That is for the user to answer.
      const { ask } = guard.hasTriedToAdd || !refuses(said) ? { ask: [] } : await readAllergies(turn.text);
      const { named, asking } = await allergyState(chatId);
      if (ask.length && !asking.length) await setAllergyState(chatId, named, ask);
      if (guard.noSuchPlace && !guard.hasAdded && !ADMITS_IT.test(said)) say(turn, placeNotFound(hindi));
      const missing = hasFailed ? [] : await foodsNotSold(turn.text, guard.notUnderstood);
      const unsaid = missing.filter(food => !saysNoTo(said, food));
      if (unsaid.length) say(turn, notSold(unsaid, hindi));
      else if (guard.hasSearched && !guard.hasFound && !guard.noSuchPlace && !guard.hasAdded && !ADMITS_IT.test(said))
        say(turn, nothingFound(hindi));
      const unlabelled = allergyWithoutLabel(turn.text);
      if (unlabelled && !saysItCannot(said, unlabelled)) say(turn, cannotCheck(unlabelled, hindi));
      const wanted = (await cannotLeaveOut(turn.text)).filter(food => !saysItCannot(said, food));
      if (wanted.length && guard.hasAdded) say(turn, cannotPromise(wanted, hindi));
      await closingLines(turn, {
        said,
        nameDishes: hasClaimedAnOrder,
        needsPreview: !hasFailed && (guard.needsPreview || hasRemoved || isUnchanged),
        isSomethingElse:
          !missing.length &&
          guard.hasAdded &&
          !ADMITS_IT.test(said) &&
          (guard.noSuchPlace ||
            (!cartBefore?.items.length && ((guard.hasSearched && !guard.hasFound) || (await isNotSold(turn))))),
      });
    }
    writer.write(chunk as any);
  }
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

/** Asks the search itself about the user's own words. "Dal and naan" is two dishes, which no single dish matches. */
async function isNotSold({ call, text }: Turn) {
  if (/\b(?:and|with|aur|plus)\b|[,&+]|और/i.test(text)) return false;
  const { terms, understood } = readQuery(text, await menuVocabulary());
  if (!terms.length && !understood.cuisine) return false; // "It's fine" names no food
  return (await call('search_restaurants', { query: text })).total_matches === 0;
}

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
async function closingLines(turn: Turn, reply: Closing) {
  const { asking } = await allergyState(turn.chatId);
  if (asking.length) {
    say(turn, areYouAllergic(asking, turn.hindi));
    show(turn, 'data-ask', asking);
  } else {
    if (reply.needsPreview && !turn.isStopped()) await previewForModel(turn);
    const card = await waitingCard(turn.chatId);
    if (card) {
      const isMisnamed =
        reply.nameDishes ||
        namesAnotherTotal(reply.said ?? '', card.total) ||
        (await namesOtherDishes(
          reply.said ?? '',
          card.items.map(({ name }) => name),
        ));
      const dishes = isMisnamed ? card.items.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ') : '';
      say(turn, (reply.isSomethingElse ? notWhatWasAsked(turn.hindi) : '') + askForYes(card.total, turn.hindi, dishes));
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

/** "Do idli" is "two idlis". Models read this "do" as English. */
async function hindiPortions(text: string) {
  const vocabulary = await menuVocabulary();
  const counts = [...text.matchAll(/\b(ek|do|teen|chaa?r|paanch)(?: plates?)? (\p{L}+)/giu)].filter(
    ([, , word]) => readQuery(word!, vocabulary).terms.length,
  );
  if (!counts.length) return '';
  const said = counts.map(([words, number]) => `"${words}" means ${HINDI_NUMBERS[number!.toLowerCase()]} portions`);
  return `note: ${said.join('; ')}`;
}

async function contextFor(turn: Turn, cart: any, order: Record<string, any>, note: string) {
  const shown = dishesLastShown(turn.past);
  const language = turn.hindi ? 'Hindi, in Devanagari' : 'English, or Hinglish if the user writes Hinglish';
  const facts = `${await factsFor(turn.userId, cart, order, shown)}\nreply in: ${language}`;
  const portions = await hindiPortions(turn.text);
  if (note || portions) return [facts, portions, note].filter(Boolean).join('\n');
  const unclear = await shouldAsk(turn.text, {
    inCart: cart?.items.length ?? 0,
    shown: shown.length,
    genieJustAsked: genieJustAsked(turn.past),
  });
  return unclear
    ? `${facts}\nhint: nothing in this message says what food is wanted; if they want food, ask one short question`
    : facts;
}

/** Cut at a user message, so that a tool call is never separated from its result. */
function lastTurns(messages: GenieMessage[]) {
  const starts = messages.flatMap((message, at) => (message.role === 'user' ? [at] : []));
  return starts.length > TURNS_SENT ? messages.slice(starts.at(-TURNS_SENT)) : messages;
}

/** A call without a result, left by Stop or a crash, would make every later message fail. */
function closeOpenCalls(message: GenieMessage): GenieMessage {
  const parts = message.parts.map(part => {
    if (part.type !== 'dynamic-tool' || part.state.startsWith('output')) return part;
    const { type, toolName, toolCallId } = part;
    return {
      type,
      toolName,
      toolCallId,
      input: part.input ?? {},
      state: 'output-error' as const,
      errorText: 'The user stopped this reply. This step may or may not have finished. Check with view_cart.',
    };
  });
  return { ...message, parts };
}

/** Adds up what each step used, for the evals and the README. */
function countSpending() {
  const spent: Spent = { models: [], steps: 0, input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost: 0 };
  return ({ part }: { part: any }) => {
    if (part.type !== 'finish-step') return undefined;
    const { usage, response } = part;
    if (!spent.models.includes(response.modelId)) spent.models = [...spent.models, response.modelId];
    spent.steps++;
    spent.input_tokens += usage.inputTokens ?? 0;
    spent.cached_tokens += usage.inputTokenDetails?.cacheReadTokens ?? 0;
    spent.output_tokens += usage.outputTokens ?? 0;
    spent.cost += costOf(response.modelId, usage);
    return { ...spent };
  };
}
