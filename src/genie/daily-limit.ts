// The model costs money, so its messages are counted per day. Ordering without the model is never limited.
// The last guard is the spending limit on the OpenRouter key itself.
import { db } from '../db.ts';

const MOST = {
  user: Number(process.env.LIMIT_USER ?? 100),
  address: Number(process.env.LIMIT_ADDRESS ?? 1000), // an office shares one, and three runs of the evals need about 700
  everyone: Number(process.env.LIMIT_ALL ?? 3000),
};

const count = async (who: string, most: number) =>
  (
    await db.query(
      `insert into chat_usage as used values ((now() at time zone 'Asia/Kolkata')::date, $1, 1)
  on conflict (day, who) do update set n = used.n + 1 where used.n < $2 returning n`,
      [who, most],
    )
  ).length > 0;

/** Counts this message. False when one of the limits is reached. */
export const mayUseModel = async (userId: string, address: string) =>
  (await count(`user:${userId}`, MOST.user)) &&
  (await count(`ip:${address}`, MOST.address)) &&
  (await count('all', MOST.everyone));
