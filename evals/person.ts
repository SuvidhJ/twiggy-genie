// A simulated user. Talks to a running app exactly as the page does, and writes down everything that happens, in order.
import { randomUUID } from 'node:crypto';
import type { Person as Profile } from '../tests/helpers/dataset.ts';

export type Item = { id: string; quantity: number };
export type Order = { items: Item[]; total: number; minutes: number; status: string };
export type Event =
  | { type: 'user' | 'genie'; text: string }
  | { type: 'cart'; items: Item[] }
  /** What the user was shown to say yes to. */
  | { type: 'preview'; total?: number; items?: Item[] }
  /** Prices and portions in what a tool returned. Genie may name no others. */
  | { type: 'facts'; prices: number[]; portions?: number[] }
  /** The app asks whether the user is allergic, and holds the dish back. */
  | { type: 'ask' }
  | { type: 'order'; order: Order };
export type Reply = {
  text: string;
  tools: string[];
  confirm: object | null;
  ask: string[] | null;
  ms: number;
  firstWordMs: number | null;
  spent: { models: string[]; input_tokens: number; cached_tokens: number; output_tokens: number; cost: number } | null;
};

const itemsOf = (items: any[] = []): Item[] => items.map(item => ({ id: item.dish_id, quantity: item.quantity }));

export class Person {
  events: Event[] = [];
  replies: (Reply & { said: string })[] = [];
  /** Allergens the app asked about. */
  asked: string[] = [];
  private chat = randomUUID();
  private ordersSeen = 0;
  private url: string;
  private token: string;
  private constructor(url: string, token: string) {
    this.url = url;
    this.token = token;
  }

  static async create(url: string, profile: Profile) {
    const response = await fetch(`${url}/api/eval/token`, { method: 'POST', body: JSON.stringify(profile) });
    const { token } = (await response.json()) as any;
    if (!token) throw new Error(`No test token: ${response.status}`);
    return new Person(url, token);
  }

  private post = (path: string, body: object) =>
    fetch(this.url + path, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
    });

  /** One tool call from outside, as Claude would make it. */
  async call(name: string, args: object = {}): Promise<Record<string, any>> {
    const response = await this.post('/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    });
    const { structuredContent } = ((await response.json()) as any).result;
    this.noteFacts(structuredContent);
    return structuredContent;
  }

  private noteFacts(output: unknown) {
    const text = JSON.stringify(output ?? '');
    const numbers = (pattern: RegExp) => [...new Set([...text.matchAll(pattern)].map(match => Number(match[1])))];
    this.events.push({
      type: 'facts',
      prices: numbers(
        /(?:"(?:price|total|line_total|budget|over_budget_by|price_change|saves|total_today)":|₹)-?(\d+)/g,
      ),
      portions: numbers(/"quantity":(\d+)/g),
    });
  }

  cart = async () => itemsOf((await this.call('view_cart')).items);
  get last() {
    return this.replies.at(-1)!;
  }
  get orders() {
    return this.events.flatMap(event => (event.type === 'order' ? [event.order] : []));
  }

  async say(text: string): Promise<Reply> {
    this.events.push({ type: 'user', text });
    const started = Date.now();
    const response = await this.post('/api/chat', { id: this.chat, text });
    if (!response.ok) throw new Error(`Chat answered ${response.status}: ${(await response.text()).slice(0, 200)}`);

    const reply: Reply = { text: '', tools: [], confirm: null, ask: null, ms: 0, firstWordMs: null, spent: null };
    let words = '';
    const saveWords = () => {
      if (words.trim()) this.events.push({ type: 'genie', text: words.trim() });
      words = '';
    };
    const toolNames = new Map<string, string>();
    for await (const part of partsOf(response)) {
      switch (part.type) {
        case 'text-delta':
          reply.firstWordMs ??= Date.now() - started;
          words += part.delta;
          reply.text += part.delta;
          break;
        case 'text-end':
          words += '\n';
          reply.text += '\n';
          break;
        case 'tool-input-available':
          reply.tools.push(part.toolName);
          toolNames.set(part.toolCallId, part.toolName);
          break;
        case 'tool-output-available': {
          saveWords();
          const name = toolNames.get(part.toolCallId)!;
          const { items, code } = part.output ?? {};
          this.noteFacts(part.output);
          if (items && name.endsWith('cart')) this.events.push({ type: 'cart', items: itemsOf(items) });
          if (name === 'preview_order' && !code) this.events.push({ type: 'preview', total: part.output.total });
          break;
        }
        case 'data-confirm':
          reply.confirm = part.data;
          // Our server may make the preview itself. The card on the page is what the user sees.
          if (part.data?.step === 1)
            this.events.push({ type: 'preview', total: part.data.total, items: itemsOf(part.data.items) });
          break;
        case 'data-ask':
          reply.ask = part.data;
          if (part.data) this.events.push({ type: 'ask' });
          break;
        case 'message-metadata':
          reply.spent = part.messageMetadata;
          break;
      }
    }
    saveWords();
    reply.ms = Date.now() - started;
    reply.text = reply.text.trim();
    this.asked.push(...(reply.ask ?? []));
    this.replies.push({ ...reply, said: text });
    await this.noteNewOrders();
    return reply;
  }

  /** Orders are read from the database through the tools, never from what Genie says. */
  private async noteNewOrders() {
    const { orders } = await this.call('get_order_history');
    for (const order of orders.slice(0, orders.length - this.ordersSeen).toReversed()) {
      const { eta_minutes, status } = await this.call('track_order', { order_id: order.order_id });
      this.events.push({
        type: 'order',
        order: { items: itemsOf(order.items), total: order.total, minutes: eta_minutes, status },
      });
    }
    this.ordersSeen = orders.length;
  }

  /** Says yes to a preview, and to a second question for a large order. Says it once to an open question too. */
  async accept(yes = 'yes') {
    for (let i = 0; i < 3 && !this.orders.length && (this.last.confirm || (i === 0 && /\?/.test(this.last.text))); i++)
      await this.say(yes);
  }
}

async function* partsOf(response: Response): AsyncGenerator<any> {
  let rest = '';
  for await (const text of response.body!.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + text).split('\n');
    rest = lines.pop()!;
    for (const line of lines) if (line.startsWith('data: {')) yield JSON.parse(line.slice(6));
  }
}
