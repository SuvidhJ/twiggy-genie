// The card of src/mcp/card in a page that is just big enough for it, with a host around it. The host passes tool calls
// on to our real /mcp, as Claude does.
import { runInNewContext } from 'node:vm';
import { setTimeout as wait } from 'node:timers/promises';
import { page as html } from '../../src/mcp/card.ts';
import { post } from './mcp.ts';

/** An element that knows only what the card uses. Nothing in it reads HTML, so a name can only become text. */
class Piece {
  tag: string;
  attributes: Record<string, string> = {};
  children: (Piece | string)[] = [];
  parent?: Piece;
  disabled = false;
  style = { setProperty() {} };
  private press?: () => unknown;
  constructor(tag: string) {
    this.tag = tag;
  }

  setAttribute(name: string, value: unknown) {
    this.attributes[name] = String(value);
    if (name === 'disabled') this.disabled = true;
  }
  addEventListener(_: 'click', press: () => unknown) {
    this.press = press;
  }
  append(...children: (Piece | string | number)[]) {
    for (const child of children) {
      if (child instanceof Piece) child.parent = this;
      this.children.push(child instanceof Piece ? child : String(child));
    }
  }
  replaceChildren(...children: (Piece | string)[]) {
    this.children = [];
    this.append(...children);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
  }
  closest(tag: string): Piece | undefined {
    return this.tag === tag ? this : this.parent?.closest(tag);
  }
  getBoundingClientRect = () => ({ height: 100 });
  focus() {}

  get all(): Piece[] {
    return [this, ...this.children.flatMap(child => (child instanceof Piece ? child.all : []))];
  }
  get textContent(): string {
    return this.children.map(child => (child instanceof Piece ? child.textContent : child)).join(' ');
  }
  set textContent(text: string) {
    this.replaceChildren(text);
  }
  /** It, or something around it such as the fieldset. */
  get isDisabled(): boolean {
    return this.disabled || this.parent?.isDisabled === true;
  }
  click() {
    if (!this.isDisabled) this.press?.();
  }
}

/** The card after a tool was called by an assistant that belongs to this token. */
export async function openCard(token: string, tool: string, args: object = {}) {
  const card = new Piece('fieldset');
  const news = new Piece('p');
  const calls: string[] = [];
  const running = new Set<number>();
  const told: string[] = [];
  const callTool = async (name: string, input: unknown) => {
    const body = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } };
    return (await (await post(token, body)).json()).result;
  };

  let hear: (event: object) => void = () => {};
  const toCard = (message: object, source: unknown = parent) => hear({ source, data: { jsonrpc: '2.0', ...message } });
  const parent = {
    async postMessage({ id, method, params }: any) {
      if (method === 'tools/call') running.add(id);
      await wait(0); // messages between windows arrive a moment later
      if (method === 'ui/initialize')
        toCard({ id, result: { hostCapabilities: { serverTools: {} }, hostContext: {} } });
      if (method === 'ui/update-model-context') told.push(params.content[0].text);
      if (method !== 'tools/call') return;
      calls.push(params.name);
      toCard({ id, result: await callTool(params.name, params.arguments) });
      running.delete(id);
    },
  };
  const document = {
    body: new Piece('body'),
    documentElement: new Piece('html'),
    createElement: (tag: string) => new Piece(tag),
    createElementNS: (_: string, tag: string) => new Piece(tag),
    getElementById: (id: string) =>
      id === 'card' ? card : id === 'news' ? news : card.all.find(piece => piece.attributes.id === id),
  };
  const window = { parent, innerWidth: 400, addEventListener: (_: string, listener: typeof hear) => (hear = listener) };
  const script = /<script type="module">(.*)<\/script>/s.exec(html())![1];
  await runInNewContext(`(async () => {${script}})()`, {
    window,
    document,
    ResizeObserver: class {
      observe() {}
    },
    setTimeout: (run: (...given: unknown[]) => void, after: number, ...given: unknown[]) =>
      setTimeout(run, after, ...given).unref(),
    clearTimeout,
  });
  toCard({ method: 'ui/notifications/tool-result', params: await callTool(tool, args) });

  /** Until the card has nothing more to ask. */
  const settle = async () => {
    do await wait(30);
    while (running.size);
  };
  await settle();
  const buttons = () => card.all.filter(piece => piece.tag === 'button');
  const find = (words: string | RegExp) =>
    buttons().find(button => `${button.attributes['aria-label'] ?? button.textContent}`.match(words));
  return {
    calls,
    told,
    toCard,
    find,
    settle,
    text: () => card.textContent,
    async press(words: string | RegExp) {
      const button = find(words);
      if (!button) throw new Error(`No button "${words}" on: ${card.textContent}`);
      button.click();
      await settle();
    },
  };
}
