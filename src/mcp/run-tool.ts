// Runs one tool for one user and turns every failure into a plain answer. MCP and the REST API both end here.
import { randomBytes } from 'node:crypto';
import { Refusal } from '../commerce/errors.ts';
import { retryOnce } from '../db.ts';
import { log, since } from '../log.ts';
import type { Reading } from './fields.ts';
import type { ToolName } from './outputs.ts';
import { TOOLS } from './tools.ts';

type Outcome = { result: Record<string, unknown>; refused: boolean };

export async function runTool(
  name: ToolName,
  userId: string,
  hasProfile: boolean,
  reading: Reading<any>,
): Promise<Outcome> {
  const start = performance.now();
  const outcome = await attempt(name, userId, hasProfile, reading);
  log({ tool: name, refused: outcome.refused ? outcome.result.code : undefined, ms: since(start) });
  return outcome;
}

async function attempt(name: ToolName, userId: string, hasProfile: boolean, reading: Reading<any>): Promise<Outcome> {
  try {
    if (!hasProfile) throw new Refusal('PROFILE_MISSING');
    const tool = TOOLS[name];
    if (reading.unreadable.length)
      throw new Refusal(tool.ifUnreadable ?? 'INVALID_INPUT', { fields: reading.unreadable });
    const run = () => tool.run(userId, reading);
    // After a lost connection we cannot know whether an add happened, so adding is never repeated for the caller.
    const result = await (name === 'add_to_cart' ? run() : retryOnce(run));
    return { result: withIgnored(result as Record<string, unknown>, reading.unknown), refused: false };
  } catch (error) {
    if (error instanceof Refusal) return { result: withIgnored(error.toResult(), reading.unknown), refused: true };
    // The details stay in our log: an error text can hold a database address or a password.
    const ref = randomBytes(4).toString('hex');
    console.error(`tool ${name} failed, ref ${ref}:`, error);
    return { result: { code: 'INTERNAL_ERROR', message: whatNow(name), ref }, refused: true };
  }
}

/** An input we do not have is never dropped in silence: the assistant would think that we used it. Search says it itself. */
function withIgnored(result: Record<string, unknown>, unknown: string[]) {
  if (!unknown.length || 'ignored_filters' in result) return result;
  const note = `Not inputs of this tool, so not used: ${unknown.join(', ').slice(0, 80)}.`;
  return { ...result, ignored_inputs: unknown, note: [result.note, note].filter(Boolean).join(' ') };
}

function whatNow(name: ToolName) {
  if (name === 'place_order') {
    return 'We could not confirm this order. Call place_order again with the same confirmation_id: it never orders twice.';
  }
  if (name === 'add_to_cart') {
    return 'We could not confirm this change. Call view_cart to see what is in the cart before trying again.';
  }
  return 'Something went wrong on our side. Nothing was ordered. Try again in a moment.';
}
