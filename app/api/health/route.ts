import { db } from '../../../src/db.ts';
import { route } from '../../../src/route.ts';

export const dynamic = 'force-dynamic';
export const GET = route(async () => {
  const [counts] = await db.query(
    'select (select count(*)::int from restaurants) as restaurants, (select count(*)::int from dishes) as dishes',
  );
  return Response.json({ ok: true, version: process.env.COMMIT, ...counts });
});
