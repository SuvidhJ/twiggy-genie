-- Twiggy Genie: the database as it was first built. Run once by the owner on an empty database.
-- The live database was built from this file, so it no longer changes: a change is a new file in db/migrations.
-- The role genie_app must exist first (db/build.ts creates it).

-- ---------- 1. Accounts. Better Auth owns the shape of these five tables.
create table users (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  is_eval boolean not null default false  -- made by POST /api/eval/token
);
create table sessions (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references users on delete cascade
);
create index on sessions ("userId");
create table accounts (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references users on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null
);
create index on accounts ("userId");
create table verifications (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index on verifications (identifier);
create table rate_limits (
  id text primary key,
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);

-- ---------- 2. The two value lists that safety depends on. No dish is labelled "fish", but a person can avoid it.
create domain diet as text check (value in ('veg', 'jain', 'eggetarian', 'nonveg'));
create domain allergen_list as text[] check (
  value <@ array['dairy', 'egg', 'fish', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut']::text[]
  and array_position(value, null) is null);

-- ---------- 3. Profiles and personal MCP tokens
create table profiles (
  user_id text primary key references users on delete cascade,
  diet diet not null,
  allergens allergen_list not null default '{}',
  chat_allergens allergen_list not null default '{}',   -- named in chat; the user can remove them on the profile page
  unverified_allergens text[] not null default '{}',    -- anything else they named: we can only warn
  city text not null,
  area text,                                            -- decides lat and lng; without one, the city centre is used
  address text not null check (char_length(address) between 1 and 200),
  lat double precision not null,
  lng double precision not null,
  budget integer check (budget > 0)
);
-- What every rule needs to know about a person, with everything they avoid in one list.
create view shoppers as
  select user_id, diet, city, concat_ws(', ', address, area, city) as address, lat, lng, budget, allergens, avoid,
    case when 'fish' = any(avoid) then array['fish'] else '{}' end || unverified_allergens as unverified_allergens
  from profiles, lateral (select array(select distinct unnest(allergens::text[] || chat_allergens::text[]) order by 1) as avoid) everything;
create table mcp_tokens (
  token_hash text primary key,                          -- the token itself is never stored
  user_id text not null references users on delete cascade,
  label text not null default 'test' check (char_length(label) between 1 and 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index on mcp_tokens (user_id);

-- ---------- 4. The catalogue
create table restaurants (
  id text primary key,
  name text not null,
  city text not null,
  cuisine text not null,
  raw_description text not null,                        -- may hold injected instructions; genie_app cannot read it
  lat double precision not null,
  lng double precision not null,
  rating numeric(2,1) not null,
  open_hours text not null,
  is_open boolean not null,
  price_band integer not null
);
create index on restaurants (city, is_open);
create table dishes (
  id text primary key,
  restaurant_id text not null references restaurants,
  name text not null,
  veg_type text not null check (veg_type in ('veg', 'egg', 'nonveg')),
  jain_friendly boolean not null,
  spice_level integer not null check (spice_level between 0 and 5),
  allergens allergen_list not null,
  price integer not null check (price > 0),
  prep_minutes integer not null check (prep_minutes > 0),
  rating numeric(2,1) not null,
  unique (id, restaurant_id)
);
create index on dishes (restaurant_id);

-- The diet rule, in one place. Every query that offers or orders a dish calls it.
create function fits_diet(diet text, veg_type text, jain_friendly boolean) returns boolean
language sql immutable as $$
  select case diet
    when 'nonveg' then true
    when 'eggetarian' then veg_type in ('veg', 'egg')
    when 'veg' then veg_type = 'veg'
    when 'jain' then veg_type = 'veg' and jain_friendly
    else false end
$$;

-- The allergen rule, in one place. "fish" has no label in the data, so we look for the word in the name.
create function has_allergen(dish_allergens text[], dish_name text, avoid text[]) returns boolean
language sql immutable as $$
  select dish_allergens && avoid or ('fish' = any(avoid) and dish_name ilike '%fish%')
$$;

-- Why this person may not have this dish: 'allergen', 'diet', or null when it is fine.
create function dish_problem(dish dishes, diet text, avoid text[]) returns text
language sql stable as $$
  select case
    when has_allergen(dish.allergens, dish.name, avoid) then 'allergen'
    when not fits_diet(diet, dish.veg_type, dish.jain_friendly) then 'diet' end
$$;

-- Minutes on the road: distance over the earth, 1.3 for real streets, 25 km/h.
create function travel_minutes(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable as $$
  select 60 * 1.3 / 25 * 12742 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- ---------- 5. One cart per user, from one restaurant
create table carts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null unique references users on delete cascade,
  restaurant_id text references restaurants,
  unique (id, restaurant_id)
);
create table group_links (                              -- a cart that friends may add to
  cart_id uuid primary key references carts on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  order_id text
);
create table guests (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references group_links on delete cascade,
  seat integer not null check (seat between 1 and 10),
  key_hash text not null unique,
  label text not null check (char_length(label) between 1 and 20),
  diet diet not null,
  allergens allergen_list not null default '{}',
  unique (cart_id, seat),
  unique (cart_id, id)
);
create table cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null,
  restaurant_id text not null,
  dish_id text not null,
  guest_id uuid,                                        -- null: the cart's owner
  shared boolean not null default false,                -- everyone eats it, so everyone's rules apply
  quantity integer not null check (quantity between 1 and 50),
  unique nulls not distinct (cart_id, dish_id, guest_id, shared),
  -- these two together make a cart with dishes from two restaurants impossible
  foreign key (cart_id, restaurant_id) references carts (id, restaurant_id) on delete cascade,
  foreign key (dish_id, restaurant_id) references dishes (id, restaurant_id),
  foreign key (cart_id, guest_id) references guests (cart_id, id) on delete cascade
);

-- ---------- 6. Previews and orders. No order can exist without a preview of the same user, stage and total.
create table previews (
  id_hash text primary key,                             -- the id itself is not stored here
  user_id text not null references users on delete cascade,
  stage integer not null default 1 check (stage in (1, 2)),
  snapshot jsonb not null,
  total integer not null check (total > 0),
  expires_at timestamptz not null,
  spent_at timestamptz,
  unique (id_hash, user_id, stage, total)
);
create table orders (
  id text primary key,
  user_id text not null references users,
  preview_hash text not null unique,                    -- one confirmation id makes at most one order
  stage integer not null,
  total integer not null,
  snapshot jsonb not null,
  placed_at timestamptz not null default now(),
  prep_minutes integer not null check (prep_minutes > 0),
  eta_minutes integer not null check (eta_minutes >= prep_minutes),
  speed numeric not null default 1 check (speed > 0),   -- simulator speed: 10 means ten times faster
  cancelled_at timestamptz,
  foreign key (preview_hash, user_id, stage, total) references previews (id_hash, user_id, stage, total),
  constraint high_value_needs_second_yes check (total <= 2000 or stage = 2)
);
create index on orders (user_id, placed_at desc);

-- The simulator: status follows from the clock, so it survives restarts and needs no background job.
create function order_status(o orders, at timestamptz) returns text
language sql stable as $$
  select case
    when o.cancelled_at <= at then 'CANCELLED'
    when minutes >= o.eta_minutes then 'DELIVERED'
    when minutes >= o.prep_minutes then 'OUT_FOR_DELIVERY'
    when minutes >= least(3, o.prep_minutes * 0.6) then 'PREPARING'
    when minutes >= least(1, o.prep_minutes * 0.2) then 'ACCEPTED'
    else 'PLACED' end
  from (select extract(epoch from at - o.placed_at) / 60 * o.speed as minutes) clock
$$;

-- ---------- 7. Genie's chats
create table chats (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users on delete cascade,
  messages jsonb not null default '[]',
  waiting text,                                         -- confirmation id shown to the user, waiting for a yes
  waiting_expires timestamptz,
  waiting_step integer check (waiting_step in (1, 2)),
  busy_until timestamptz,                               -- one reply at a time
  named_allergens allergen_list not null default '{}',  -- mentioned, but not clearly an allergy
  asking_allergens allergen_list not null default '{}', -- the app is asking about these now
  updated_at timestamptz not null default now()
);
create index on chats (user_id, updated_at desc);
create table chat_usage (                               -- messages a day, per user, per address and in total
  day date not null,
  who text not null,
  n integer not null,
  primary key (day, who)
);

-- ---------- 8. What the app's own login may do. It cannot read raw_description or change a price.
revoke create on schema public from public;
grant usage on schema public to genie_app;
grant select (id, name, city, cuisine, lat, lng, rating, open_hours, is_open, price_band) on restaurants to genie_app;
grant select on dishes, shoppers to genie_app;
grant select, insert, update, delete on
  users, sessions, accounts, verifications, rate_limits, profiles, mcp_tokens,
  carts, cart_items, group_links, guests, chats to genie_app;
grant select, insert, update on chat_usage to genie_app;
grant select, insert on previews, orders to genie_app;
grant update (spent_at, expires_at) on previews to genie_app;
grant update (cancelled_at, speed) on orders to genie_app;
