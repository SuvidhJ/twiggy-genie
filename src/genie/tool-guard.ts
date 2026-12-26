// Stands between the model and the MCP tools for one reply. The server's own checks stay in force; this adds
// what only the chat knows: which calls came together, what the user named, and what the model must not see.
import type { ToolSet } from 'ai';
import { allergensMeantBy } from '../commerce/allergens.ts';
import { db } from '../db.ts';
import { onlyWantsToEat, readAllergies } from './allergy-reader.ts';
import { allergyState, setAllergyState, setWaiting } from './chat-store.ts';
import { sortIn } from '../commerce/read-query.ts';
import { onlyAsksToSee } from './follow-through.ts';
import { readResult } from './mcp-client.ts';
import { type ShownDish, dishesInResult } from './shown-dishes.ts';
import type { CallTool } from './types.ts';

/** The model never gets these. Our server places the order after a yes, and the facts block holds the profile. */
const HIDDEN = new Set(['place_order', 'get_profile']);
/**
 * Models send calls together. These must run one at a time, in order, or a preview would miss the dish added
 * beside it.
 */
const IN_ORDER = new Set(['add_to_cart', 'update_cart', 'preview_order', 'cancel_order', 'avoid_allergen']);
/** Broken arguments arrive as {} without a word. For these tools {} is never right. */
const NEEDS_INPUT = new Set([
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'update_cart',
  'suggest_swaps',
  'avoid_allergen',
]);
const BAD_INPUT = new Set(['INVALID_INPUT', 'INVALID_FILTER', 'INVALID_QUANTITY']);

const SWAPPED =
  /\b(?:swap|replace|change) (?:the|my) ([a-z ]{3,30}?) (?:for|with|to) (?:something|anything|another)\b/i;

type Result = Record<string, any>;
type Options = {
  chatId: string;
  /** The user's message that this reply answers. */
  text: string;
  /** Everything the user has written in this chat. */
  allText: string;
  /** The highest price of a dish that was in the cart, or 0. */
  priceInCart: number;
  /** This message only told us about an allergy: the rest of the cart stays. */
  keepCart: boolean;
  call: CallTool;
  /** The user pressed Stop. */
  isStopped: () => boolean;
  /** The waiting preview appeared or went away. */
  onPreview: () => Promise<void>;
  onCartChange: () => void;
};

export class ToolGuard {
  /** Calls the model got wrong. After two, the backup model takes over. */
  badCalls = 0;
  /** The cart changed and the user has not seen the new order yet. */
  needsPreview = false;
  /** It called at least one tool. */
  hasActed = false;
  /** The user named a restaurant that does not exist here or is closed. */
  noSuchPlace = false;
  hasSearched = false;
  /** A search gave it dishes to choose from. */
  hasFound = false;
  hasTriedToAdd = false;
  /** It took a dish out. */
  hasTakenOut = false;
  /** Every dish that a tool returned to it. */
  dishesSeen: ShownDish[] = [];
  /** It put a dish in the cart. */
  hasAdded = false;
  /** Its dish was refused only because the cart holds another restaurant. */
  mustReplaceCart = false;
  /** Its last dish did not go in: it waits for an answer about an allergy, or the server refused it. */
  notAdded: 'held' | 'refused' | null = null;
  /** What the dish it added costs, for all its portions. */
  addedFor: number | undefined;
  /** Words of its searches that are on no menu. */
  notUnderstood = new Set<string>();

  private options: Options;
  private queue: Promise<unknown> = Promise.resolve();
  private batch = -1;
  private refusedInBatch: string | null = null;
  private previewedInBatch = false;
  private added = new Set<string>();

  constructor(options: Options) {
    this.options = options;
  }

  wrap(tools: ToolSet): ToolSet {
    const visible = Object.entries(tools).filter(([name]) => !HIDDEN.has(name));
    return Object.fromEntries(
      visible.map(([name, tool]) => {
        const { outputSchema: _, toModelOutput: __, ...rest } = tool as any; // they would show the model the unedited result
        const run = (input: Result, options: any) => this.run(name, tool, input ?? {}, options);
        const execute = (input: Result, options: any) =>
          IN_ORDER.has(name) ? this.enqueue(() => run(input, options)) : run(input, options);
        return [name, { ...rest, execute }];
      }),
    );
  }

  private enqueue(work: () => Promise<Result>) {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  private async run(name: string, tool: any, input: Result, options: any): Promise<Result> {
    const inOrder = IN_ORDER.has(name);
    this.hasActed = true;
    if (name === 'update_cart' && Number(input?.quantity) === 0) this.hasTakenOut = true;
    else if (name === 'add_to_cart' || name === 'update_cart') this.hasTriedToAdd = true;
    if (this.options.isStopped()) return notRun('The user stopped this reply.');
    if (inOrder) this.startBatch(options.messages.length);

    if (NEEDS_INPUT.has(name) && !Object.keys(input).length) {
      this.badCalls++;
      if (inOrder) await this.markRefused(name);
      return {
        code: 'INVALID_INPUT',
        message: 'Nothing was done: the inputs were empty or unreadable. Send them again as JSON.',
      };
    }
    const isOwnLimit =
      name === 'search_restaurants' &&
      input.max_price !== undefined &&
      !LIMIT.test(this.options.allText) &&
      !(input.max_price <= this.options.priceInCart); // "find a cheaper one" is a limit too
    if (isOwnLimit) input = { ...input, max_price: undefined };
    const sort = sortIn(this.options.text);
    if (name === 'search_restaurants' && sort) input = { ...input, sort };
    else if (input.sort && !WANTS_SORTING.test(this.options.text)) input = { ...input, sort: undefined };
    // "Paneer fried rice" without paneer finds nothing.
    if (name === 'search_restaurants' && Array.isArray(input.exclude) && input.query) {
      const query = String(input.query).toLowerCase();
      input = {
        ...input,
        exclude: input.exclude.filter((word: unknown) => !query.includes(String(word).toLowerCase())),
      };
    }
    if (name === 'add_to_cart' && this.options.keepCart) input = { ...input, replace_cart: undefined };
    if (name === 'suggest_swaps') input = { ...input, exclude: this.unwantedIn(input.exclude) };
    const stop =
      this.reasonNotToRun(name, input) ??
      (await this.mistakenAllergy(name, input)) ??
      (await this.askAboutAllergyFirst(name, input));
    if (stop) return stop;

    // Not passing on the abort signal: a tool that has started always finishes, so we know what it did.
    const run = async (sent: Result) =>
      ({ ...readResult(await tool.execute(sent, { ...options, abortSignal: undefined })) }) as Result;
    let result = await run(input);
    // "A light Jain lunch" is no North Indian lunch: a kind of food that only the model thought of must not hide the rest.
    if (result.total_matches === 0 && input.cuisine && !this.names(input.cuisine))
      result = await run({ ...input, cuisine: undefined });
    if (inOrder) this.options.onCartChange();
    this.dishesSeen.push(...dishesInResult(result));
    if (BAD_INPUT.has(result.code)) this.badCalls++;
    if (result.code && inOrder) await this.markRefused(name);
    else if (name === 'add_to_cart') {
      this.hasAdded = true;
      const added = result.items?.find((item: any) => item.dish_id === String(input.dish_id).toUpperCase());
      this.addedFor = added && added.price * added.quantity;
      this.added.add(keyOf(input));
    } else if (name === 'update_cart') this.added.clear(); // a dish taken out may come back

    if (!result.code && (name === 'add_to_cart' || name === 'update_cart'))
      this.needsPreview = result.items?.length > 0;
    if (name === 'add_to_cart') this.mustReplaceCart = result.code === 'DIFFERENT_RESTAURANT' && !this.options.keepCart;
    if (name === 'add_to_cart' || name === 'update_cart')
      this.notAdded = result.code && !this.mustReplaceCart ? 'refused' : null;
    if (result.similar_restaurants && !result.similar_restaurants.length) this.noSuchPlace = true;
    if (name === 'search_restaurants' && !result.code) this.hasSearched = true;
    // A model that searches for the whole message tells us nothing about which of its words are food.
    const isWholeMessage = isSame(input.query, this.options.text) && this.options.text.trim().split(/\s+/).length > 3;
    if (!isWholeMessage) for (const word of result.not_understood ?? []) this.notUnderstood.add(word);
    if (name === 'preview_order' && result.confirmation_id) {
      this.needsPreview = false;
      await setWaiting(this.options.chatId, result.confirmation_id);
      this.previewedInBatch = true;
      await this.options.onPreview();
    }
    const { confirmation_id: _, address: __, ...forModel } = result;
    if (name === 'add_to_cart' && !result.code) {
      const others = result.items.filter((item: any) => item.dish_id !== String(input.dish_id).toUpperCase());
      return others.length ? { ...forModel, next: stillThere(others) } : forModel;
    }
    if (name === 'search_restaurants' && result.together) this.hasFound = true;
    if (result.total_matches === 0 && result.hidden?.allergen + result.hidden?.diet > 0)
      return { ...forModel, next: NEXT_IF_BLOCKED };
    if (name === 'search_restaurants' && this.noSuchPlace) return { ...forModel, next: NEXT_IF_NOT_HERE };
    if (name !== 'search_restaurants' || !result.restaurants?.length) return forModel;
    this.hasFound = true;
    if (isOwnLimit)
      forModel.summary += ' max_price was not used: the user named no limit, and their usual budget is only a hint.';
    return { ...forModel, next: wantsToLook(this.options.text) ? NEXT_IF_LOOKING : NEXT };
  }

  /** Calls sent together see the same chat history, so its length tells us when a new batch begins. */
  private startBatch(historyLength: number) {
    if (this.batch === historyLength) return;
    this.batch = historyLength;
    this.refusedInBatch = null;
    this.previewedInBatch = false;
  }

  /**
   * An unreadable call reaches us last, even when the model sent it first. A preview made before it is incomplete:
   * drop it.
   */
  private async markRefused(name: string) {
    this.refusedInBatch = name;
    if (!this.previewedInBatch) return;
    this.previewedInBatch = false;
    await setWaiting(this.options.chatId, null);
    await this.options.onPreview();
  }

  /** The user wrote this word, or the first part of it: "desserts" and "dessert". */
  private names(words: unknown) {
    const text = this.options.allText.toLowerCase();
    return (
      String(words)
        .toLowerCase()
        .match(/[a-z]{4,}/g) ?? []
    ).some(word => text.includes(word.slice(0, 6)));
  }

  private reasonNotToRun(name: string, input: Result): Result | null {
    // A swap whose "add" was refused must not go on to remove the old dish.
    const finishes =
      name === 'preview_order' || name === 'cancel_order' || (name === 'update_cart' && Number(input.quantity) === 0);
    if (this.refusedInBatch && finishes) {
      return notRun(
        `Not done, because ${this.refusedInBatch} was refused in the same reply. Read that refusal, then decide again.`,
      );
    }
    if (name === 'add_to_cart' && ONLY_LOOKING.test(this.options.text))
      return notRun('The user asked to add nothing yet. Show at most three choices with prices, and stop there.');
    // A model that repeats itself must not multiply the order.
    if (name === 'add_to_cart' && this.added.has(keyOf(input))) {
      return notRun('This dish was already added in this reply. Use update_cart to change the quantity.');
    }
    return null;
  }

  /** "Swap the paneer for something milder": the new dish must not be paneer. Models often leave that out. */
  private unwantedIn(sent: unknown): string[] {
    const swapped = SWAPPED.exec(this.options.text)?.[1];
    return [...(Array.isArray(sent) ? sent : sent ? [String(sent)] : []), ...(swapped ? [swapped] : [])];
  }

  private async mistakenAllergy(name: string, input: Result): Promise<Result | null> {
    if (name !== 'avoid_allergen') return null;
    const allergens = allergensMeantBy(String(input.allergen)) ?? [];
    const { ask } = await readAllergies(this.options.text);
    if (allergens.length && allergens.every(allergen => ask.includes(allergen)))
      return notRun(
        'The app asks the user about this itself, as soon as such a dish goes in. Now search for the food they want and add it, also when it is for a friend.',
      );
    const isFood = await onlyWantsToEat(this.options.text, allergens);
    return isFood ? notRun('The user asked for this food. They did not say that they avoid it.') : null;
  }

  /** The user named an allergen without saying why, and this dish has it. The app asks; the model does not decide. */
  private async askAboutAllergyFirst(name: string, input: Result): Promise<Result | null> {
    if (name !== 'add_to_cart' && name !== 'preview_order') return null;
    const { chatId, call } = this.options;
    const { named } = await allergyState(chatId);
    if (!named.length) return null;
    const dishes =
      name === 'add_to_cart'
        ? [String(input.dish_id)]
        : ((await call('view_cart')).items ?? [])
            .filter((item: any) => !item.added_by || item.to_share)
            .map((item: any) => item.dish_id);
    const [{ found }] = (await db.query(
      `select array(select distinct allergen from dishes d, unnest($2::text[]) allergen
        where d.id = any($1) and has_allergen(d.allergens, d.name, array[allergen]) order by allergen) as found`,
      [dishes, named],
    )) as [{ found: string[] }];
    if (!found.length) return null;
    this.notAdded = 'held';
    await this.markRefused(name);
    await setAllergyState(chatId, named, found);
    return {
      code: 'ASK_FIRST',
      message: `Not done. The app is now asking the user about ${found.join(', ')}. End your turn; do not ask it yourself.`,
    };
  }
}

/**
 * A price the user could have meant. Without one, a price limit is the model's own idea, mostly from the usual budget,
 * and hides dishes the user may well want: going over that budget brings a warning, not a refusal.
 */
const LIMIT = /[0-9०-९]{3}|\b(?:hundred|sau|thousand|hazaa?r)\b|सौ|हज़ार|हजार/i;
const WANTS_SORTING =
  /cheap|pric|expens|cost|less|afford|budget|sast|मेहंग|महंग|सस्त|fast|quick|soon|hurry|early|jaldi|time|long|जल्दी/i;
/** "Do not add anything yet", but not "do not add onions". */
const ONLY_LOOKING =
  /\b(?:do not|don['’]?t) (?:add|order)(?: (?:anything|it|them|that|any|yet|now))*\s*(?:[.,!]|$)|\babhi (?:mat|kuch mat)\b/i;
const wantsToLook = (text: string) => ONLY_LOOKING.test(text) || onlyAsksToSee(text);
const NEXT_IF_LOOKING =
  'The user asked to see what there is: offer at most three of these, add nothing, and do not say that you will.';
/** Asked for a prawn curry they cannot have, nobody wants a medu vada in the cart. */
const NEXT_IF_BLOCKED =
  'Say first that it is not available for them, and why. Then offer at most three of these with their prices. Add nothing until the user picks one.';
/** They named a restaurant that is not in their city. */
const NEXT_IF_NOT_HERE =
  'Say first that this restaurant is not available. Then offer at most three of the dishes under instead, each with its restaurant and price. Add nothing until the user picks one.';
/** Small models like to list what they found and stop there. */
const NEXT =
  'Unless the user asked to see choices: call add_to_cart with the best match now, then preview_order. Write nothing before that.';

/** "Idli instead of the dosa" ended with both, because models forget the old dish. */
const stillThere = (others: { dish_id: string; name: string }[]) =>
  `The cart also still holds ${others.map(({ dish_id, name }) => `${name} (${dish_id})`).join(', ')}. ` +
  'If the user wanted the new dish instead of one of these, set that one to 0 with update_cart now, before the preview.';

const isSame = (a: unknown, b: string) => String(a).toLowerCase().trim() === b.toLowerCase().trim();
const notRun = (message: string) => ({ code: 'NOT_RUN', message });
const keyOf = (input: Result) => JSON.stringify([String(input.dish_id).toUpperCase(), Number(input.quantity ?? 1)]);
