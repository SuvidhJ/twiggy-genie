// A friend with the link. No account: a secret cookie that opens only this group's page.
import { joinGroup, leaveGroup, readAsGuest, setGuestDish } from '../../../../src/commerce/group.ts';
import { nudge } from '../../../../src/genie/live.ts';
import { limiter, tooMany, visitorOf } from '../../../../src/limits.ts';
import { Problem, readJson, route } from '../../../../src/route.ts';

const COOKIE = 'tg_guest';
const waitFor = limiter({ most: 300, perSeconds: 60 });
const keyIn = (request: Request) => request.headers.get('cookie')?.match(/(?:^|; )tg_guest=([\w-]+)/)?.[1] ?? '';
const cookie = (key: string, seconds: number) =>
  `${COOKIE}=${key}; Path=/api/group/guest; HttpOnly; SameSite=Lax; Max-Age=${seconds}${process.env.APP_URL?.startsWith('https:') ? '; Secure' : ''}`;

export const GET = route(async request => Response.json(await readAsGuest(keyIn(request))));

export const POST = route(async request => {
  const wait = waitFor(visitorOf(request));
  if (wait) return tooMany(wait);
  if (request.headers.get('origin') !== process.env.APP_URL) throw new Problem(403, 'Not allowed.');
  const body = await readJson(request);

  if (body.action === 'join') {
    const { key, hostId } = await joinGroup(body);
    nudge(hostId);
    return Response.json(await readAsGuest(key), { headers: { 'set-cookie': cookie(key, 2 * 60 * 60) } });
  }
  const key = keyIn(request);
  if (body.action === 'leave') {
    nudge(await leaveGroup(key));
    return Response.json({ ok: true }, { headers: { 'set-cookie': cookie('', 0) } });
  }
  nudge(await setGuestDish(key, body));
  return Response.json(await readAsGuest(key));
});
