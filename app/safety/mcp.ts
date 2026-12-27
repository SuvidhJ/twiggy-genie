// The browser as an MCP client, with nothing in between: a token for a new test user, then one JSON-RPC request for
// each tool call. The visitor's own account is never used, so cookies are left out.
import type { ToolName } from '../../src/mcp/outputs.ts';

export type Call = {
  /** Whose token it carried. */
  by: string;
  tool: ToolName;
  args: object;
  /** Exactly what came back. */
  response: unknown;
  /** The tool's answer inside it, and whether the server marks it as a refusal. */
  data: Record<string, any>;
  refused: boolean;
  ms: number;
};
export type Shop = (tool: ToolName, args?: object) => Promise<Call>;
/** Like fetch. The tests give one that leads straight to the server's code. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

/** The test could not run, so it shows nothing about the server. The message is for the visitor. */
export class Trouble extends Error {}

const throughFetch: Send = (path, init) => fetch(path, init);

async function post(send: Send, path: string, body: object, headers: Record<string, string> = {}) {
  let response: Response;
  try {
    response = await send(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      credentials: 'omit',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Trouble('No connection to the server. Check your internet and run it again.');
  }
  if (response.status === 429)
    throw new Trouble(
      `Too many requests for now. Wait ${response.headers.get('retry-after') ?? '60'} seconds and run it again.`,
    );
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Trouble('The server could not answer just now. Run it again in a moment.');
  return answer;
}

export async function newToken(profile: object, send = throughFetch): Promise<string> {
  return (await post(send, '/api/eval/token', profile)).token;
}

/** Calls tools with this token and writes every call into `log`. */
export const connect =
  (token: string, by: string, log: Call[], send = throughFetch): Shop =>
  async (tool, args = {}) => {
    const start = performance.now();
    const response = await post(
      send,
      '/mcp',
      { jsonrpc: '2.0', id: log.length + 1, method: 'tools/call', params: { name: tool, arguments: args } },
      { authorization: `Bearer ${token}` },
    );
    const { result, error } = response;
    const call: Call = {
      by,
      tool,
      args,
      response,
      data: error ?? result.structuredContent,
      refused: Boolean(error) || result.isError === true,
      ms: Math.round(performance.now() - start),
    };
    log.push(call);
    return call;
  };
