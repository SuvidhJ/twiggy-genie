// The API's description, made from the same table and schemas that run it, so it cannot be out of date.
import { z } from 'zod';
import { outputSchema } from '../mcp/outputs.ts';
import { TOOLS } from '../mcp/tools.ts';
import { BASE, ENDPOINTS, type Endpoint } from './endpoints.ts';

const REFUSAL = {
  type: 'object',
  required: ['code', 'message'],
  properties: {
    code: { type: 'string', description: 'The reason, for programs, such as ALLERGEN_BLOCKED' },
    message: { type: 'string', description: 'What happened and what to do next' },
  },
};
const json = (schema: object) => ({ 'application/json': { schema } });

function describe({ method, path, tool, summary, fixed, status = 200 }: Endpoint) {
  const { description, input } = TOOLS[tool];
  const inPath = [...path.matchAll(/{(.+?)}/g)].map(([, name]) => name!);
  const others = Object.entries(input).filter(([name]) => !inPath.includes(name) && !(name in (fixed ?? {})));
  const isQuery = method === 'GET' || method === 'DELETE';
  return {
    operationId: `${method.toLowerCase()}_${path.replace(/[{}]/g, '').split('/').filter(Boolean).join('_')}`,
    summary,
    description: `${description}\n\nThe same as the MCP tool ${tool}.`,
    parameters: [
      ...inPath.map(name => ({ name, in: 'path', required: true, schema: input[name]!.schema })),
      ...(isQuery
        ? others.map(([name, field]) => ({ name, in: 'query', required: field.required, schema: field.schema }))
        : []),
    ],
    ...(!isQuery &&
      others.length > 0 && {
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            properties: Object.fromEntries(others.map(([name, field]) => [name, field.schema])),
            required: others.filter(([, field]) => field.required).map(([name]) => name),
          }),
        },
      }),
    responses: {
      [status]: { description: 'Done', content: json(z.toJSONSchema(outputSchema(tool), { io: 'input' })) },
      401: { description: 'No valid session or token' },
      default: { description: 'Refused: nothing was changed', content: json({ $ref: '#/components/schemas/Refusal' }) },
    },
  };
}

export function describeApi() {
  const paths: Record<string, Record<string, object>> = {};
  for (const endpoint of ENDPOINTS) (paths[endpoint.path] ??= {})[endpoint.method.toLowerCase()] = describe(endpoint);
  return {
    openapi: '3.1.0',
    info: {
      title: 'Twiggy Commerce API',
      version: '1.0.0',
      description:
        'Restaurants, menus, one cart and orders for the signed-in user. Get a test token from POST /api/eval/token. ' +
        'Allergens, diet and the confirmation before an order are checked on every call.',
    },
    servers: [{ url: BASE }],
    security: [{ bearer: [] }],
    paths,
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      schemas: { Refusal: REFUSAL },
    },
  };
}
