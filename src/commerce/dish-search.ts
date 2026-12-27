// The search query. One round trip: matching dishes, near misses, and counts of what was hidden and why.
import { db } from '../db.ts';

export type Criteria = {
  city: string;
  diet: string;
  avoid: string[];
  lat: number;
  lng: number;
  /** Each is a dish in words. A match has all the words of one of them, in its name or cuisine. Empty: any dish. */
  dishes: string[][];
  exclude: string[];
  /** Shows only what costs more: for the dishes that the budget leaves out. */
  above_price: number | null;
  max_price: number | null;
  min_spice: number | null;
  max_spice: number | null;
  max_eta_minutes: number | null;
  min_rating: number | null;
  veg_only: boolean;
  nonveg_only: boolean;
  cuisine: string | null;
  restaurant_id: string | null;
  /** The user's usual budget. Dearer dishes are shown only when nothing else matches. */
  budget: number | null;
  /** null: the best rated dish first, like best_dish. */
  sort: Sort | null;
  limit: number;
};
export type Sort = 'cheapest' | 'fastest' | 'best_dish' | 'best_restaurant';

export type FoundDish = {
  id: string;
  name: string;
  price: number;
  spice_level: number;
  veg_type: string;
  allergens: string[];
  rating: number;
  eta_minutes: number;
  exact: boolean;
  over_budget: boolean;
  restaurant_id: string;
  restaurant: string;
  cuisine: string;
  restaurant_rating: number;
};
export type Counts = { matches: number; over_budget: number; allergen: number; diet: number; closed: number };

const SEARCH = `
with wanted as (
  select * from jsonb_to_record($1) as w(city text, diet text, avoid text[], lat float8, lng float8,
    dishes jsonb, exclude text[], above_price int, max_price int, min_spice int, max_spice int, max_eta_minutes int, min_rating numeric,
    veg_only boolean, nonveg_only boolean, cuisine text, restaurant_id text, budget int, sort text, "limit" int)
),
candidates as (
  select d.id, d.name, d.price, d.spice_level, d.veg_type, d.allergens, d.rating,
    r.id as restaurant_id, r.name as restaurant, r.cuisine, r.rating as restaurant_rating, r.is_open,
    d.prep_minutes + travel as eta,                               -- compared with the longest wait
    d.prep_minutes + round(travel)::int as eta_minutes,           -- shown, here and in the cart
    dish_problem(d, w.diet, w.avoid) as problem, named.missing, named.shares_a_word
  from wanted w
  join restaurants r on r.city = w.city
  join dishes d on d.restaurant_id = r.id
  cross join lateral travel_minutes(w.lat, w.lng, r.lat, r.lng) as travel
  cross join lateral (select regexp_split_to_array(lower(d.name || ' ' || r.cuisine), '[^a-z0-9]+') as words) label
  cross join lateral (
    select coalesce(min(missing), 0) as missing, bool_or(missing < jsonb_array_length(dish)) as shares_a_word
    from jsonb_array_elements(w.dishes) as dish cross join lateral (
      select count(*)::int as missing from jsonb_array_elements_text(dish) as word where word <> all(label.words)) as m
  ) named
  where not label.words && w.exclude
    and (w.restaurant_id is null or r.id = w.restaurant_id)
    and (w.cuisine is null or lower(r.cuisine) = lower(w.cuisine))
    and (w.min_rating is null or r.rating >= w.min_rating)
    and (w.above_price is null or d.price > w.above_price)
    and (w.max_price is null or d.price <= w.max_price)
    and (w.min_spice is null or d.spice_level >= w.min_spice)
    and (w.max_spice is null or d.spice_level <= w.max_spice)
    and (not w.veg_only or d.veg_type = 'veg')
    and (not w.nonveg_only or d.veg_type = 'nonveg')
),
judged as (
  select c.*,
    c.problem is null and (w.max_eta_minutes is null or c.eta <= w.max_eta_minutes) as suits,
    coalesce(c.price > w.budget, false) as over_budget
  from candidates c cross join wanted w
),
counts as (
  select
    count(*) filter (where suits and is_open and not over_budget)::int as matches,
    count(*) filter (where suits and is_open and over_budget)::int as over_budget,
    count(*) filter (where problem = 'allergen')::int as allergen,
    count(*) filter (where problem = 'diet')::int as diet,
    count(*) filter (where suits and not is_open and not over_budget)::int as closed
  from judged where missing = 0
),
ranked as (
  select j.*, row_number() over (partition by j.restaurant_id order by j.missing, j.rating desc, j.eta, j.id) as in_place
  from judged j cross join wanted w cross join counts n
  where j.suits and j.is_open
    and (j.missing = 0 or j.shares_a_word)
    and (not j.over_budget or (n.matches = 0 and j.missing = 0))
),
shown as (
  select r.*, row_number() over (
    order by r.missing, r.over_budget,
      case w.sort when 'cheapest' then r.price when 'fastest' then r.eta when 'best_restaurant' then -r.restaurant_rating
        when 'best_dish' then null else case when r.over_budget then r.price end end,
      r.rating desc, r.eta, r.id) as position
  from ranked r cross join wanted w
  -- a list of the best restaurants would otherwise be the whole menu of one
  where w.sort is distinct from 'best_restaurant' or r.in_place <= 3
)
select
  (select to_jsonb(counts) from counts) as counts,
  coalesce((
    select jsonb_agg(to_jsonb(s) || jsonb_build_object('exact', s.missing = 0) order by s.position)
    from shown s cross join wanted w where s.position <= w."limit"), '[]') as dishes`;

export async function searchDishes(criteria: Criteria): Promise<{ counts: Counts; dishes: FoundDish[] }> {
  const [row] = await db.query(SEARCH, [JSON.stringify(criteria)]);
  return row as { counts: Counts; dishes: FoundDish[] };
}
