// /api/v1/*: the shop for programs and for our own page. Sign in with the session cookie or a bearer token.
import { userOf } from '../auth/session.ts';
import { db } from '../db.ts';
import { nudge } from '../genie/live.ts';
import { callsPerUser, tooMany } from '../limits.ts';
import { readArguments } from '../mcp/fields.ts';
import { runTool } from '../mcp/run-tool.ts';
import { TOOLS } from '../mcp/tools.ts';
import { Problem, readJson } from '../route.ts';
import { BASE, STATUS, findEndpoint } from './endpoints.ts';
import { describeApi } from './openapi.ts';

export async function handleRest(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method === 'HEAD' ? 'GET' : request.method; // the same answer, without its body
  const path = pathname.slice(BASE.length);
  if (method === 'GET' && (path === '/openapi.json' || path === '' || path === '/'))
    return Response.json(describeApi(), { headers: { 'cache-control': 'public, max-age=3600' } });

  const { endpoint, inPath, allowed } = findEndpoint(method, path);
  if (!endpoint && allowed.length)
    return Response.json(
      { error: `Use ${allowed.join(' or ')} here.` },
      { status: 405, headers: { allow: allowed.join(', ') } },
    );
  if (!endpoint) throw new Problem(404, `Nothing here. The API is described at ${BASE}/openapi.json.`);

  const userId = await userOf(request, { orToken: true });
  const wait = callsPerUser(userId);
  if (wait) return tooMany(wait);
  const { tool, fixed, status = 200 } = endpoint;
  const sent =
    method === 'GET' || method === 'DELETE'
      ? joined(searchParams)
      : Object.keys(TOOLS[tool].input).some(name => !(name in inPath))
        ? await readJson(request)
        : {}; // the address says it all, so no body is needed
  const [profile] = await db.query('select from profiles where user_id = $1', [userId]);
  const reading = readArguments(TOOLS[tool].input, { ...sent, ...inPath, ...fixed });
  const { result, refused } = await runTool(tool, userId, Boolean(profile), reading);
  if (TOOLS[tool].kind !== 'reads') nudge(userId);
  return Response.json(result, {
    status: refused ? (STATUS[String(result.code)] ?? 409) : status,
    headers: { 'cache-control': 'no-store' },
  });
}

/** A list may come as `exclude=a&exclude=b`, the way OpenAPI writes it, or as `exclude=a,b`. */
const joined = (params: URLSearchParams) =>
  Object.fromEntries([...new Set(params.keys())].map(name => [name, params.getAll(name).join(',')]));
