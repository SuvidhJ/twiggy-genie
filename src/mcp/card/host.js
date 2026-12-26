// Talks to the app that shows the card (Claude, ChatGPT, VS Code): JSON-RPC messages to the window around it.
// The official library does this and much more, in 260 KB. The card needs these forty lines.
const waiting = new Map();
let lastId = 0;
/** To any address, because we cannot know the host's. Nothing secret goes out: the host made every tool call itself. */
const send = message => window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*');

export function ask(method, params) {
  const id = ++lastId;
  send({ id, method, params });
  return new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
}

export const tell = (method, params) => send({ method, params });

/** `on` holds what to do for each message of the host. */
export function listen(on) {
  window.addEventListener('message', ({ source, data }) => {
    if (source !== window.parent || data?.jsonrpc !== '2.0') return; // another frame must not pass for the host
    const { id, method, params, result, error } = data;
    if (method) {
      on[method]?.(params ?? {});
      if (id === undefined) return; // told, not asked
      if (['ping', 'ui/resource-teardown'].includes(method)) send({ id, result: {} });
      else send({ id, error: { code: -32601, message: 'Unknown method' } });
      return;
    }
    const question = waiting.get(id);
    waiting.delete(id);
    if (error) question?.reject(new Error(error.message));
    else question?.resolve(result);
  });
}

/** Asks the host to run one of our tools. Never throws: the host may say no, or lose the connection. */
export async function callTool(name, args = {}) {
  try {
    return answerOf(await ask('tools/call', { name, arguments: args }));
  } catch {
    return { code: 'NO_ANSWER' };
  }
}

/** Every tool sends its answer twice, as data and as text. Some hosts pass on only the text. */
export const answerOf = result => result.structuredContent ?? JSON.parse(result.content[0].text);
