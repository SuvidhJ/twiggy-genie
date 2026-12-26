// The MCP server: publishes the tools and runs them for the signed-in user.
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { inputSchema } from './fields.ts';
import { type ToolName, outputSchema } from './outputs.ts';
import { runTool } from './run-tool.ts';
import { TOOLS } from './tools.ts';

const INSTRUCTIONS =
  'Twiggy orders food for the signed-in user. To order: search_restaurants, add_to_cart, preview_order, ' +
  'show the preview, wait for a clear yes, then place_order. Safety rules are checked by the server and cannot be switched off. ' +
  'If a tool refuses, tell the user why and offer what it suggests.';

export const mcpHandler = createMcpHandler(() => {
  const server = new McpServer(
    { name: 'twiggy', version: '1.0.0' },
    {
      capabilities: { tools: { listChanged: false } },
      instructions: INSTRUCTIONS,
      // The list is the same for everyone and changes only with a new version.
      cacheHints: { 'tools/list': { ttlMs: 3_600_000, cacheScope: 'public' } },
    },
  );
  for (const [name, tool] of Object.entries(TOOLS) as [ToolName, (typeof TOOLS)[ToolName]][]) {
    server.registerTool(
      name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: inputSchema(tool.input),
        outputSchema: outputSchema(name),
        annotations: {
          readOnlyHint: tool.kind === 'reads',
          destructiveHint: tool.kind === 'destructive',
          idempotentHint: tool.kind === 'reads' || tool.isRepeatable === true,
          openWorldHint: false,
        },
      },
      async (reading, context) => {
        const { userId, hasProfile } = context.http!.authInfo!.extra as { userId: string; hasProfile: boolean };
        const { result, refused } = await runTool(name, userId, hasProfile, reading);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
          isError: refused,
        };
      },
    );
  }
  return server;
});
