// Genie uses the same tools, through the same door and the same checks, as Claude or Cursor would.
import { createMCPClient } from '@ai-sdk/mcp';
import { handleMcp } from '../mcp/http.ts';
import { createGenieToken, deleteToken } from '../mcp/tokens.ts';
import type { CallTool } from './types.ts';

/** We store only hashes of tokens, so Genie cannot look one up. Each reply gets its own, deleted at the end. */
export async function connectAs(userId: string) {
  const token = await createGenieToken(userId);
  try {
    const client = await createMCPClient({
      transport: {
        type: 'http',
        url: 'http://twiggy.internal/mcp',
        headers: { authorization: `Bearer ${token}` },
        // The server is in this same app, so the request goes straight to it and never touches the network.
        fetch: (url: RequestInfo | URL, init?: RequestInit) => handleMcp(new Request(url, init)),
      },
    });
    const call: CallTool = async (name, args = {}) => readResult(await client.callTool({ name, arguments: args }));
    const close = async () => {
      await client.close().catch(() => {});
      await deleteToken(token).catch(() => {}); // it expires in five minutes anyway
    };
    return { call, tools: () => client.tools(), close };
  } catch (error) {
    await deleteToken(token).catch(() => {});
    throw error;
  }
}

export const readResult = (result: any): Record<string, any> =>
  result.structuredContent ?? JSON.parse(result.content[0].text);
