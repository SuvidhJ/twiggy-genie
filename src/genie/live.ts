// The cart and orders, pushed to every open tab of a user. nudge() makes their tabs look now instead of at the next
// tick.
import { db } from '../db.ts';

const LOOK_EVERY = 2000;
type Shared = { twiggyTabs?: Map<string, Set<() => void>>; twiggyStreams?: Set<() => void> };
const shared = globalThis as Shared;
const tabs = (shared.twiggyTabs ??= new Map<string, Set<() => void>>());

export const nudge = (userId: string) => tabs.get(userId)?.forEach(look => look());

function watch(userId: string, look: () => void) {
  const mine = tabs.get(userId) ?? new Set();
  tabs.set(userId, mine.add(look));
  return () => {
    mine.delete(look);
    if (!mine.size) tabs.delete(userId);
  };
}

// Open streams would keep the app from shutting down when a new version is deployed.
if (!shared.twiggyStreams) {
  shared.twiggyStreams = new Set();
  process.once('SIGTERM', () => shared.twiggyStreams!.forEach(end => end()));
}
const streams = shared.twiggyStreams;

const STATE = `
  select
    (select json_build_object('id', r.id, 'name', r.name) from carts c join restaurants r on r.id = c.restaurant_id
      where c.user_id = $1 and exists (select from cart_items i where i.cart_id = c.id)) as restaurant,
    coalesce((select json_agg(json_build_object('line_id', i.id, 'dish_id', d.id, 'name', d.name, 'quantity', i.quantity, 'price', d.price,
        'veg_type', d.veg_type, 'by', g.label, 'shared', i.shared) order by g.seat nulls first, i.dish_id)
      from carts c join cart_items i on i.cart_id = c.id join dishes d on d.id = i.dish_id
      left join guests g on g.id = i.guest_id where c.user_id = $1), '[]') as items,
    coalesce((select json_agg(g.label order by g.seat) from guests g join carts c on c.id = g.cart_id where c.user_id = $1), '[]') as friends,
    exists (select from group_links l join carts c on c.id = l.cart_id
      where c.user_id = $1 and l.order_id is null and l.expires_at > now()) as group_open,
    s.budget, s.diet, array(select distinct unnest(s.avoid) order by 1) as avoid,
    array(select distinct name from unnest(s.unverified_allergens) name where name <> all(s.avoid) order by 1) as cannot_check,
    coalesce((select json_agg(json_build_object('id', o.id, 'total', o.total, 'status', order_status(o, now()),
        'restaurant', (select name from restaurants where id = o.snapshot->>'restaurant_id'),
        'items', (select json_agg(json_build_object('name', i->>'name', 'quantity', (i->>'quantity')::int))
          from jsonb_array_elements(o.snapshot->'items') i),
        'minutes_left', case when order_status(o, now()) not in ('DELIVERED', 'CANCELLED') then
          greatest(1, ceil(o.eta_minutes - extract(epoch from now() - o.placed_at) / 60 * o.speed))::int end,
        'eta_minutes', o.eta_minutes, 'prep_minutes', o.prep_minutes, 'placed_at', o.placed_at) order by o.placed_at desc)
      from (select * from orders where user_id = $1 order by placed_at desc limit 5) o), '[]') as orders
  from (select $1::text as id) me left join shoppers s on s.user_id = me.id`;

export const readState = async (userId: string) => (await db.query(STATE, [userId]))[0]!;

/** Server-sent events: the whole state, each time it changes. */
export function liveResponse(userId: string) {
  let end = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      let last = '';
      let quietLooks = 0;
      let looking = false;
      let lookAgain = false;
      let over = false;

      const look = async () => {
        if (over) return;
        if (looking) {
          lookAgain = true;
          return;
        }
        looking = true;
        try {
          const state = JSON.stringify(await readState(userId));
          if (over) return;
          if (state !== last) {
            last = state;
            quietLooks = 0;
            send(`data: ${state}\n\n`);
          } else if (++quietLooks % 8 === 0) send(': still here\n\n'); // or a proxy may close a quiet stream
        } catch {
          // the database is away for a moment: the next tick tries again
        } finally {
          looking = false;
          if (lookAgain) {
            lookAgain = false;
            void look();
          }
        }
      };
      const timer = setInterval(look, LOOK_EVERY);
      const unwatch = watch(userId, look);
      end = () => {
        over = true;
        clearInterval(timer);
        unwatch();
        streams.delete(end);
        try {
          controller.close();
        } catch {
          /* the page closed it first */
        }
      };
      streams.add(end);
      send('retry: 2000\n\n');
      void look();
    },
    cancel() {
      end();
    },
  });
  return new Response(body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform' },
  });
}
