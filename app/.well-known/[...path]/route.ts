// Some MCP clients look here for OAuth details and stumble over an HTML "not found" page. We use tokens, so: a JSON
// 404.
export const GET = () => Response.json({ error: 'Not found' }, { status: 404 });
