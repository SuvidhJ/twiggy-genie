// Talks to the app the way an outside program does: a token first, then JSON over HTTP. No server needed.
import './database.ts';

const { handleTestToken } = await import('../../src/auth/test-user.ts');
const { route } = await import('../../src/route.ts');
const handleMcp = route((await import('../../src/mcp/http.ts')).handleMcp);

const URL = 'http://twiggy.test/mcp';

export { handleMcp };
export const askForToken = (profile: unknown) =>
  route(handleTestToken)(
    new Request('http://twiggy.test/api/eval/token', { method: 'POST', body: JSON.stringify(profile) }),
  );

export async function newToken(profile: object = {}): Promise<string> {
  const response = await askForToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 2000, ...profile });
  return (await response.json()).token;
}

export const post = (token: string | null, body: unknown, headers: Record<string, string> = {}) =>
  handleMcp(
    new Request(URL, {
      method: 'POST',
      headers: { ...(token && { authorization: `Bearer ${token}` }), ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

export type Answer = Record<string, any> & { refused: boolean };

/** Calls one tool with a plain request, as a script with no MCP library would. */
export const caller =
  (token: string) =>
  async (name: string, args?: unknown): Promise<Answer> => {
    const response = await post(token, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    });
    const { result, error } = await response.json();
    if (error) return { ...error, refused: true };
    return { ...JSON.parse(result.content[0].text), refused: result.isError === true };
  };

/** A new user with this profile, ready to call tools. */
export const newCaller = async (profile?: object) => caller(await newToken(profile));

/** For the official MCP client, which wants a fetch function. */
export const fetchHere = (url: string | globalThis.URL | Request, init?: RequestInit) =>
  handleMcp(new Request(url, init));
export const MCP_URL = new globalThis.URL(URL);
