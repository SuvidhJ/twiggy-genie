// The MCP server: publishes the tools and runs them for the signed-in user.
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { cardFor, registerCard } from './card.ts';
import { inputSchema } from './fields.ts';
import { type ToolName, outputSchema } from './outputs.ts';
import { registerPrompts } from './prompts.ts';
import { runTool } from './run-tool.ts';
import { TOOLS } from './tools.ts';

const INSTRUCTIONS =
  'Twiggy orders food for the signed-in user. To order: search_restaurants, add_to_cart, preview_order, ' +
  'show the preview, wait for a clear yes, then place_order. Safety rules are checked by the server and cannot be switched off. ' +
  'If a tool refuses, tell the user why and offer what it suggests. ' +
  'Menus have labels and no ingredients: say "marked Jain-friendly" or "no peanut listed", never "safe" or "pure Jain".';

/** The lists and the card are the same for everyone and change only with a new version. */
const FOR_AN_HOUR = { ttlMs: 3_600_000, cacheScope: 'public' } as const;
const NEVER_CHANGES = { listChanged: false };

export const mcpHandler = createMcpHandler(() => {
  const site = process.env.APP_URL;
  const server = new McpServer(
    {
      name: 'twiggy',
      title: 'Twiggy Genie',
      version: '1.0.0',
      ...(site && {
        websiteUrl: site,
        icons: [{ src: `${site}/icon.svg`, mimeType: 'image/svg+xml', sizes: ['any'] }],
      }),
    },
    {
      capabilities: { tools: NEVER_CHANGES, resources: NEVER_CHANGES, prompts: NEVER_CHANGES },
      instructions: INSTRUCTIONS,
      cacheHints: {
        'tools/list': FOR_AN_HOUR,
        'prompts/list': FOR_AN_HOUR,
        'resources/list': FOR_AN_HOUR,
        'resources/read': FOR_AN_HOUR,
      },
    },
  );
  registerCard(server);
  registerPrompts(server);
  for (const [name, tool] of Object.entries(TOOLS) as [ToolName, (typeof TOOLS)[ToolName]][]) {
    server.registerTool(
      name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: inputSchema(tool.input),
        outputSchema: outputSchema(name),
        _meta: cardFor(name),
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
