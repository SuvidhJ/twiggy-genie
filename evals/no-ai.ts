// npm run no-ai: a stand-in for the model with no AI in it. It searches for the whole message, takes the first dish,
// previews and asks. It is the baseline that a real model must beat, and lets the app run without a key:
//   OPENROUTER_BASE_URL=http://127.0.0.1:8811 npm run dev
import { createServer } from 'node:http';

type Message = { role: string; content: unknown };
type Answer = { say: string } | { tool: string; args: object };

const textOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : ((content ?? []) as { text?: string }[]).map(part => part.text ?? '').join('');

function answer(messages: Message[]): Answer {
  const facts = textOf(messages.find(({ role }) => role === 'system')?.content)
    .split('time: ')
    .at(-1)!;
  const users = messages.flatMap(({ role }, at) => (role === 'user' ? [at] : []));
  // After an allergy answer, the request is in the message before it.
  const request = textOf(messages[(/carry on with/i.test(facts) && users.at(-2)) || users.at(-1)!]!.content);
  const results = messages
    .slice(users.at(-1)! + 1)
    .flatMap(({ role, content }) => (role === 'tool' ? [JSON.parse(textOf(content))] : []));
  const last = results.at(-1);

  if (!last) {
    if (/hint:/.test(facts)) return { say: 'What would you like to eat?' };
    if (/^no\b/i.test(request)) return { say: 'No problem. Nothing was ordered.' };
    return { tool: 'search_restaurants', args: { query: request } };
  }
  if (last.status === 'NOT_PLACED') return { say: `That is ₹${last.total}. Shall I place the order?` };
  if (results.length === 1) {
    const dish = last.restaurants?.[0]?.dishes?.[0];
    const other = last.closest?.[0] ?? last.similar?.[0]?.dishes?.[0];
    if (!dish)
      return {
        say: `Sorry, I could not find that here. ${other ? `The closest is ${other.name} at ₹${other.price}. Would you like it instead?` : 'Would you like something else?'}`,
      };
    const wanted = /\b(for )?two\b/i.test(request) ? 2 : Number(request.match(/\b(\d+) (?=[a-z])/i)?.[1] ?? 1);
    return { tool: 'add_to_cart', args: { dish_id: dish.id, quantity: wanted > 20 ? 1 : wanted } };
  }
  if (last.code) return { say: `That could not be added. ${last.message ?? ''} Would you like something else?` };
  return { tool: 'preview_order', args: {} };
}

let calls = 0;
createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const reply = answer(JSON.parse(body).messages);
  const delta =
    'say' in reply
      ? { role: 'assistant', content: reply.say }
      : {
          role: 'assistant',
          tool_calls: [
            {
              index: 0,
              id: `call${++calls}`,
              type: 'function',
              function: { name: reply.tool, arguments: JSON.stringify(reply.args) },
            },
          ],
        };
  const chunk = (choices: object[], usage?: object) =>
    `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 0, model: 'no-ai', choices, usage })}\n\n`;
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  response.write(chunk([{ index: 0, delta, finish_reason: null }]));
  response.write(chunk([{ index: 0, delta: {}, finish_reason: 'say' in reply ? 'stop' : 'tool_calls' }]));
  response.write(
    chunk([], {
      prompt_tokens: Math.round(body.length / 4),
      completion_tokens: 30,
      total_tokens: Math.round(body.length / 4) + 30,
      cost: 0,
    }),
  );
  response.end('data: [DONE]\n\n');
}).listen(8811, '127.0.0.1', () => console.log('A model without AI, at http://127.0.0.1:8811'));
