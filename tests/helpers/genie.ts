// A chat with a scripted model in place of the real one: it says exactly what a test tells it to.
import { randomUUID } from 'node:crypto';
import { MockLanguageModelV4 } from 'ai/test';
import { newToken } from './mcp.ts';

const { handleConfirm, handleReadChat, handleSendMessage, handleStop } = await import('../../src/genie/routes.ts');

/** One step of the model: words, or tool calls sent together. `raw` sends arguments exactly as written. */
export type Step = string | { tool: string; input?: object; raw?: string }[] | { chunks: any[] } | { error: Error };

const USAGE = {
  inputTokens: { total: 100, noCache: 60, cacheRead: 40, cacheWrite: 0 },
  outputTokens: { total: 10, text: 10, reasoning: 0 },
};
const finish = (reason: string) => ({ type: 'finish', finishReason: { unified: reason, raw: reason }, usage: USAGE });

function chunksOf(step: Step): any[] {
  if (typeof step === 'string') {
    const text = step
      ? [
          { type: 'text-start', id: 't' },
          { type: 'text-delta', id: 't', delta: step },
          { type: 'text-end', id: 't' },
        ]
      : [];
    return [...text, finish('stop')];
  }
  if (Array.isArray(step)) {
    return [
      ...step.map(({ tool, input = {}, raw }) => ({
        type: 'tool-call',
        toolCallId: randomUUID(),
        toolName: tool,
        input: raw ?? JSON.stringify(input),
      })),
      finish('tool-calls'),
    ];
  }
  return 'chunks' in step ? step.chunks : [];
}

export function scriptedModel(name = 'main') {
  const script: Step[] = [];
  const prompts: any[] = [];
  const model = new MockLanguageModelV4({
    provider: 'test',
    modelId: name,
    doStream: async options => {
      prompts.push(options);
      const step = script.shift() ?? 'Done.';
      if (typeof step === 'object' && 'error' in step) throw step.error;
      const chunks = [
        { type: 'stream-start', warnings: [] },
        { type: 'response-metadata', id: 'r', modelId: name, timestamp: new Date() },
        ...chunksOf(step),
      ];
      const stream = new ReadableStream({
        async start(controller) {
          for (const chunk of chunks) {
            if (chunk.wait) await new Promise(resolve => setTimeout(resolve, chunk.wait));
            else
              try {
                controller.enqueue(chunk);
              } catch {
                return;
              } // stopped
          }
          try {
            controller.close();
          } catch {
            /* stopped */
          }
        },
      });
      return { stream: stream as any };
    },
  });
  return { model, script, prompts };
}

export class Chat {
  id = randomUUID() as string;
  main = scriptedModel('main');
  backup = scriptedModel('backup');
  token: string;
  constructor(token: string) {
    this.token = token;
  }

  request = (path: string, body?: object) =>
    new Request(`http://twiggy.test${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${this.token}` },
      body: body && JSON.stringify(body),
    });

  /** Sends a message and returns the response without waiting for the reply to end. */
  start = (text: string, ...steps: Step[]) => {
    this.main.script.push(...steps);
    return handleSendMessage(this.request('/api/chat', { id: this.id, text }), {
      main: this.main.model,
      backup: this.backup.model,
    });
  };

  /** Sends a message, waits for the end and returns what the page received. */
  async say(text: string, ...steps: Step[]) {
    const events = eventsIn(await (await this.start(text, ...steps)).text());
    const last = (type: string) => events.findLast(event => event.type === type)?.data;
    return {
      events,
      text: events
        .filter(event => event.type === 'text-delta')
        .map(event => event.delta)
        .join(' '),
      status: last('data-status') as string,
      confirm: last('data-confirm') as Record<string, any> | null,
      ask: last('data-ask') as string[] | null,
      order: last('data-order') as { order_id: string } | undefined,
      /** What each tool answered: its code, or "ok". */
      tools: events.filter(event => event.type === 'tool-output-available').map(event => event.output.code ?? 'ok'),
    };
  }

  load = async () => (await (await handleReadChat(this.request(`/api/chat?id=${this.id}`))).json()).chat;
  stop = () => handleStop(this.request('/api/chat/stop', { id: this.id }));
  confirm = async (confirmation_id: string) =>
    (await handleConfirm(this.request('/api/order/confirm', { id: this.id, confirmation_id }))).json();
}

export const eventsIn = (stream: string): any[] =>
  stream
    .split('\n')
    .filter(line => line.startsWith('data: {'))
    .map(line => JSON.parse(line.slice(6)));
export const newChat = async (profile?: object) => new Chat(await newToken(profile));
