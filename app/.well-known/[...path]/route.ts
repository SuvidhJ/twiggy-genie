import { documentAt } from '../../../src/connect/addresses.ts';

export const dynamic = 'force-dynamic'; // the documents hold APP_URL, which a build does not know

// Some MCP clients look here for a sign-in and stumble over an HTML "not found" page. Only /connect/mcp has one, so for
// any other address: a JSON 404.
export const GET = (request: Request) => {
  const document = documentAt(new URL(request.url).pathname);
  return document
    ? Response.json(document, { headers: { 'access-control-allow-origin': '*' } })
    : Response.json({ error: 'Not found' }, { status: 404 });
};
