// The MCP server: publishes the tools, runs them for the signed-in user, and turns every failure into a plain answer.
import { randomBytes } from 'node:crypto';
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { Refusal } from '../commerce/errors.ts';
import { retryOnce } from '../db.ts';
import { type Reading, inputSchema } from './fields.ts';
import { type ToolName, outputSchema } from './outputs.ts';
import { TOOLS } from './tools.ts';

const INSTRUCTIONS =
  'Twiggy orders food for the signed-in user. To order: search_restaurants, add_to_cart, preview_order, ' +
  'show the preview, wait for a clear yes, then place_order. Safety rules are checked by the server and cannot be switched off. ' +
  'If a tool refuses, tell the user why and offer what it suggests.';

export const mcpHandler = createMcpHandler(() => {
  const server = new McpServer(
    { name: 'twiggy', version: '1.0.0' },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );
  for (const [name, tool] of Object.entries(TOOLS) as [ToolName, (typeof TOOLS)[ToolName]][]) {
    server.registerTool(
      name,
      {
        description: tool.description,
        inputSchema: inputSchema(tool.input),
        outputSchema: outputSchema(name),
        annotations: {
          readOnlyHint: tool.kind === 'reads',
          destructiveHint: tool.kind === 'destructive',
          openWorldHint: false,
        },
      },
      async (reading, context) => {
        const { userId, hasProfile } = context.http!.authInfo!.extra as { userId: string; hasProfile: boolean };
        const { result, refused } = await runTool(name, userId, hasProfile, reading);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
          isError: refused,
        };
      },
    );
  }
  return server;
});

async function runTool(name: ToolName, userId: string, hasProfile: boolean, reading: Reading<any>) {
  try {
    if (!hasProfile) throw new Refusal('PROFILE_MISSING');
    const tool = TOOLS[name];
    if (reading.unreadable.length)
      throw new Refusal(tool.ifUnreadable ?? 'INVALID_INPUT', { fields: reading.unreadable });
    const run = () => tool.run(userId, reading);
    // After a lost connection we cannot know whether an add happened, so adding is never repeated for the caller.
    const result = await (name === 'add_to_cart' ? run() : retryOnce(run));
    return { result: result as Record<string, unknown>, refused: false };
  } catch (error) {
    if (error instanceof Refusal) return { result: error.toResult(), refused: true };
    // The details stay in our log: an error text can hold a database address or a password.
    const ref = randomBytes(4).toString('hex');
    console.error(`tool ${name} failed, ref ${ref}:`, error);
    return { result: { code: 'INTERNAL_ERROR', message: whatNow(name), ref }, refused: true };
  }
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
