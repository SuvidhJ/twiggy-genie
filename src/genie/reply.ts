// One reply from Genie, start to finish. The order of the steps is the design:
//   1. the answer to an open allergy question   2. allergies in the new message
//   3. a yes or no to a waiting preview         4. a tap on a dish or an old order
//   5. only then the model
// Steps 1 to 4 are plain code, so they work the same whatever the model does, and even when it is down.
import {
  convertToModelMessages,
  createUIMessageStream,
  generateId,
  isStepCount,
  streamText,
  toUIMessageStream,
} from 'ai';
import { afterModel, closingLines } from './after-model.ts';
import { handleAllergies } from './allergy-steps.ts';
import type { Answer } from './answer-reader.ts';
import { namesFood, shouldAsk } from './ask-hint.ts';
import { RENEW_BUSY_EVERY, finishReply, stayBusy, waitingCard } from './chat-store.ts';
import { mayUseModel } from './daily-limit.ts';
import { factsFor, isOnItsWay } from './facts.ts';
import { addWhatItSaid, claimsOfAdding, dishesItSaid, meantToAdd } from './follow-through.ts';
import { type Trouble, insteadOfUntrue, limitReached, modelTrouble } from './lines.ts';
import { limitIn, searchIfBlocked } from './gaps.ts';
import { nudge } from './live.ts';
import { connectAs } from './mcp-client.ts';
import { looksFirst, models as configuredModels, troubleFrom } from './model.ts';
import { NOT_A_YES, answerToOrder, handleWaitingPreview, hindiPortions, setPortions } from './order-answer.ts';
import { PROMPT } from './prompt.ts';
import { guardReply } from './reply-guard.ts';
import { dishesLastShown, genieJustAsked, userText } from './shown-dishes.ts';
import { handleTap } from './tapped.ts';
import { ToolGuard } from './tool-guard.ts';
import { KnownPrices, onlyTrue } from './truth-filter.ts';
import { type Request, type Turn, countSpending, readCart, say, show, showStatus, wantsHindi } from './turn.ts';
import type { GenieMessage } from './types.ts';

const MOST_STEPS = 8;
const TURNS_SENT = 12;
const TIME = {
  totalMs: 60_000,
  firstChunkMs: Number(process.env.FIRST_CHUNK_MS ?? 20_000),
  chunkMs: Number(process.env.CHUNK_MS ?? 15_000),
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
        wanted: text,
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
      if (allergyNote === null) return;
      const preview = await handleWaitingPreview(turn, allergyNote !== '');
      if (preview === 'answered') return;
      if (await handleTap(turn)) return;
      if (!(await mayUseModel(userId, request.address))) {
        say(turn, limitReached(turn.hindi));
        return showStatus(turn);
      }
      const wasWithdrawn = preview === 'withdrawn';
      if (wasWithdrawn && (await setPortions(turn))) return closingLines(turn, { needsPreview: true });
      const answer = wasWithdrawn ? await answerToOrder(turn, stop.signal) : null;
      if (answer === 'done') return;
      const note = allergyNote || (wasWithdrawn ? NOT_A_YES : '');
      const keepCart = allergyNote !== '';
      await askModel(
        turn,
        await connection.tools(),
        { note, keepCart, wasWithdrawn, wasDropped: preview === 'dropped', answer },
        stop.signal,
      );
    },
  });
}

// ---------- Step 5: the model

async function askModel(
  turn: Turn,
  tools: Parameters<ToolGuard['wrap']>[0],
  {
    note,
    keepCart,
    wasWithdrawn,
    wasDropped,
    answer,
  }: { note: string; keepCart: boolean; wasWithdrawn: boolean; wasDropped: boolean; answer: Answer | null },
  signal: AbortSignal,
) {
  const { chatId, userId, call, writer, hindi, messageMetadata } = turn;
  const configured = turn.models ?? configuredModels();
  const { main, backup } = configured;
  const [cartBefore, order] = await Promise.all([readCart(turn), turn.call('track_order')]);
  const mustLook = !turn.past.length && !cartBefore?.items.length && (await namesFood(turn.text));
  const context = await contextFor(turn, cartBefore, order, note);
  const guard = new ToolGuard({
    chatId,
    text: turn.text,
    allText: turn.history.flatMap(message => (message.role === 'user' ? [userText([message])] : [])).join('\n'),
    priceInCart: Math.max(0, ...(cartBefore?.items ?? []).map((item: any) => item.price)),
    keepCart,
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
      if (guard.badCalls + failedCalls >= 2) return { model: backup };
      return mustLook && !steps.length ? { model: looksFirst(configured) } : undefined;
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
    if (message.role === 'user') {
      prices.learnFromUser(userText([message]));
      prices.learnFromUser(String((await limitIn(userText([message]))) ?? '')); // "teen sau ke andar"
    } else prices.learn(message.parts);
  }
  let hasClaimedAnOrder = false;
  let hasAskedForYes = false;
  let isCut = false;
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
      notAdded: () => guard.notAdded,
      chosenFor: () => guard.addedFor ?? (cartBefore?.items.length === 1 ? cartBefore.total : undefined),
      instead: why => {
        isCut ||= why === 'cut';
        return insteadOfUntrue(why, hindi);
      },
      onFalseOrder: () => (hasClaimedAnOrder = true),
      onAskForYes: () => (hasAskedForYes = true),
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
      const dishes = dishesItSaid(said, [...guard.dishesSeen, ...dishesLastShown(turn.past)], cartBefore?.items);
      const isInCart = dishes.every(({ id }) => cartBefore?.items.some((item: any) => item.dish_id === id));
      const hasLeftOpen =
        guard.mustReplaceCart || (!guard.hasTriedToAdd && (guard.hasFound || (dishes.length > 0 && !isInCart)));
      const hasPromised =
        guard.hasTakenOut || !guard.hasFound ? claimsOfAdding(said).length > 0 : meantToAdd(said, turn.text);
      if (hasLeftOpen && !hasFailed && !turn.isStopped() && hasPromised) {
        const messages = [...request.messages, ...(await result.responseMessages)];
        const promise = { ...request, model: backup, messages, dishes, signal, messageMetadata };
        for await (const extra of addWhatItSaid(promise)) writer.write(extra as any);
      }
      await afterModel(turn, {
        guard,
        said,
        cartBefore,
        wasWithdrawn,
        wasDropped,
        answer,
        hasClaimedAnOrder,
        hasAskedForYes,
        isCut,
        hasFailed,
      });
    }
    writer.write(chunk as any);
  }
}

async function contextFor(turn: Turn, cart: any, order: Record<string, any>, note: string) {
  const shown = dishesLastShown(turn.past);
  const language = turn.hindi ? 'Hindi, in Devanagari' : 'English, or Hinglish if the user writes Hinglish';
  const facts = `${await factsFor(turn.userId, cart, order, shown)}\nreply in: ${language}`;
  const portions = await hindiPortions(turn.text);
  const searchFirst = (await searchIfBlocked(turn.call, turn.wanted)) ? SEARCH_FIRST : '';
  if (note || portions || searchFirst) return [facts, portions, note, searchFirst].filter(Boolean).join('\n');
  const unclear = await shouldAsk(turn.text, {
    inCart: cart?.items.length ?? 0,
    shown: shown.length,
    genieJustAsked: genieJustAsked(turn.past),
  });
  return unclear
    ? `${facts}\nhint: nothing in this message says what food is wanted; if they want food, ask one short question`
    : facts;
}

/** Refusing from the profile alone, the model offered a "fish curry" that no menu has. */
const SEARCH_FIRST =
  'hint: their profile rules out the food they name. Call search_restaurants with it anyway: it returns what is there instead. Offer nothing else';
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
