// Stands between the model and the MCP tools for one reply. The server's own checks stay in force; this adds
// what only the chat knows: which calls came together, what the user named, and what the model must not see.
import type { ToolSet } from 'ai';
import { allergensMeantBy } from '../commerce/allergens.ts';
import { db } from '../db.ts';
import { onlyWantsToEat } from './allergy-reader.ts';
import { allergyState, setAllergyState, setWaiting } from './chat-store.ts';
import { readResult } from './mcp-client.ts';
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

type Result = Record<string, any>;
type Options = {
  chatId: string;
  /** The user's message that this reply answers. */
  text: string;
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
  /** The user's own words that no dish matches, although the model then added a dish. */
  notFound: string | null = null;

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
    const stop =
      this.reasonNotToRun(name, input) ??
      (await this.mistakenAllergy(name, input)) ??
      (await this.askAboutAllergyFirst(name, input));
    if (stop) return stop;

    // Not passing on the abort signal: a tool that has started always finishes, so we know what it did.
    const result = { ...readResult(await tool.execute(input, { ...options, abortSignal: undefined })) };
    if (inOrder) this.options.onCartChange();
    if (BAD_INPUT.has(result.code)) this.badCalls++;
    if (result.code && inOrder) await this.markRefused(name);
    else if (name === 'add_to_cart') this.added.add(keyOf(input));
    else if (name === 'update_cart') this.added.clear(); // a dish taken out may come back

    if (!result.code && (name === 'add_to_cart' || name === 'update_cart'))
      this.needsPreview = result.items?.length > 0;
    if (name === 'search_restaurants') this.noteMiss(String(input.query ?? ''), result);
    if (name === 'preview_order' && result.confirmation_id) {
      this.needsPreview = false;
      await setWaiting(this.options.chatId, result.confirmation_id);
      this.previewedInBatch = true;
      await this.options.onPreview();
    }
    const { confirmation_id: _, address: __, ...forModel } = result;
    return forModel;
  }

  private noteMiss(query: string, result: Result) {
    const said = new Set(this.options.text.toLowerCase().match(/[a-z]+/g));
    const words = query.toLowerCase().match(/[a-z]+/g) ?? [];
    const isMiss = result.total_matches === 0 && !result.restaurants?.length;
    if (isMiss && words.length && words.every(word => said.has(word))) this.notFound ??= query;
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

  private reasonNotToRun(name: string, input: Result): Result | null {
    // A swap whose "add" was refused must not go on to remove the old dish.
    const finishes =
      name === 'preview_order' || name === 'cancel_order' || (name === 'update_cart' && Number(input.quantity) === 0);
    if (this.refusedInBatch && finishes) {
      return notRun(
        `Not done, because ${this.refusedInBatch} was refused in the same reply. Read that refusal, then decide again.`,
      );
    }
    // A model that repeats itself must not multiply the order.
    if (name === 'add_to_cart' && this.added.has(keyOf(input))) {
      return notRun('This dish was already added in this reply. Use update_cart to change the quantity.');
    }
    return null;
  }

  private async mistakenAllergy(name: string, input: Result): Promise<Result | null> {
    if (name !== 'avoid_allergen') return null;
    const isFood = await onlyWantsToEat(this.options.text, allergensMeantBy(String(input.allergen)) ?? []);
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
    await this.markRefused(name);
    await setAllergyState(chatId, named, found);
    return {
      code: 'ASK_FIRST',
      message: `Not done. The app is now asking the user about ${found.join(', ')}. End your turn; do not ask it yourself.`,
    };
  }
}

const notRun = (message: string) => ({ code: 'NOT_RUN', message });
const keyOf = (input: Result) => JSON.stringify([String(input.dish_id).toUpperCase(), Number(input.quantity ?? 1)]);
