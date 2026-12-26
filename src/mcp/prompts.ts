// Ready-made requests. Assistants offer them to the person as commands, such as /order_food.
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

const THEN_ASK = 'Then show me the preview, and order only after I say yes to it.';
const say = (text: string) => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text } }] });

export function registerPrompts(server: McpServer) {
  server.registerPrompt(
    'order_food',
    {
      title: 'Order food',
      description: 'From a craving to a preview of the order',
      argsSchema: z.object({
        craving: z.string().describe('Such as: something spicy, or masala dosa for two'),
        budget: z.string().optional().describe('The most to spend, in rupees'),
      }),
    },
    ({ craving, budget }) =>
      say(`Order food for me with Twiggy: ${craving}${budget ? `, for at most ₹${budget} in total` : ''}. ${THEN_ASK}`),
  );
  server.registerPrompt(
    'my_usual',
    { title: 'My usual', description: 'What this user orders most, ready to order again' },
    () =>
      say(`Put my usual from Twiggy in the cart. If part of it cannot be ordered today, tell me which. ${THEN_ASK}`),
  );
}
