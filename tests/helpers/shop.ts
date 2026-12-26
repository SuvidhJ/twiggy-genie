// The page's buttons: the REST API, called by the name of the tool behind it.
import './database.ts';
import type { ToolName } from '../../src/mcp/outputs.ts';
import type { Visitor } from './browser.ts';

const { requestFor } = await import('../../src/api/endpoints.ts');
const { GET: rest } = await import('../../app/api/v1/[[...path]]/route.ts');

export function press(visitor: Visitor, tool: ToolName, args?: object) {
  const { path, ...options } = requestFor(tool, args);
  return visitor.send(rest, path, options);
}
export const shop = async (visitor: Visitor, tool: ToolName, args?: object) => (await press(visitor, tool, args)).body;
