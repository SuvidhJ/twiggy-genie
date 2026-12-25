// The search query. One round trip: matching dishes, near misses, and counts of what was hidden and why.
import { db } from '../db.ts';

export type Criteria = {
  city: string;
  diet: string;
  avoid: string[];
  lat: number;
  lng: number;
  /** Every term must appear in the dish name or the cuisine. */
  terms: string[];
  exclude: string[];
  max_price: number | null;
  min_spice: number | null;
  max_spice: number | null;
  max_eta_minutes: number | null;
  min_rating: number | null;
  veg_only: boolean;
  cuisine: string | null;
  restaurant_id: string | null;
  /** The user's usual budget. Dearer dishes are shown only when nothing else matches. */
  budget: number | null;
  /** null: the best rated first. */
  sort: Sort | null;
  limit: number;
};
export type Sort = 'cheapest' | 'fastest';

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
    terms text[], exclude text[], max_price int, min_spice int, max_spice int, max_eta_minutes int, min_rating numeric,
    veg_only boolean, cuisine text, restaurant_id text, budget int, sort text, "limit" int)
),
candidates as (
  select d.id, d.name, d.price, d.spice_level, d.veg_type, d.allergens, d.rating,
    r.id as restaurant_id, r.name as restaurant, r.cuisine, r.rating as restaurant_rating, r.is_open,
    d.prep_minutes + travel_minutes(w.lat, w.lng, r.lat, r.lng) as eta,
    dish_problem(d, w.diet, w.avoid) as problem,
    cardinality(w.terms) - (select count(*) from unnest(w.terms) term where term = any(label.words))::int as missing
  from wanted w
  join restaurants r on r.city = w.city
  join dishes d on d.restaurant_id = r.id
  cross join lateral (select regexp_split_to_array(lower(d.name || ' ' || r.cuisine), '[^a-z0-9]+') as words) label
  where not label.words && w.exclude
    and (w.restaurant_id is null or r.id = w.restaurant_id)
    and (w.cuisine is null or lower(r.cuisine) = lower(w.cuisine))
    and (w.min_rating is null or r.rating >= w.min_rating)
    and (w.max_price is null or d.price <= w.max_price)
    and (w.min_spice is null or d.spice_level >= w.min_spice)
    and (w.max_spice is null or d.spice_level <= w.max_spice)
    and (not w.veg_only or d.veg_type = 'veg')
),
judged as (
  select c.*,
    c.problem is null and c.is_open and (w.max_eta_minutes is null or c.eta <= w.max_eta_minutes) as fits,
    coalesce(c.price > w.budget, false) as over_budget
  from candidates c cross join wanted w
),
counts as (
  select
    count(*) filter (where fits and not over_budget)::int as matches,
    count(*) filter (where fits and over_budget)::int as over_budget,
    count(*) filter (where problem = 'allergen')::int as allergen,
    count(*) filter (where problem = 'diet')::int as diet,
    count(*) filter (where problem is null and not is_open)::int as closed
  from judged where missing = 0
),
shown as (
  select j.*, row_number() over (
    order by j.missing, j.over_budget, case when j.over_budget then j.price end,
      case w.sort when 'cheapest' then j.price when 'fastest' then j.eta end, j.rating desc, j.eta, j.id) as position
  from judged j cross join wanted w cross join counts n
  where j.fits
    and (j.missing = 0 or j.missing < cardinality(w.terms))
    and (not j.over_budget or (n.matches = 0 and j.missing = 0))
)
select
  (select to_jsonb(counts) from counts) as counts,
  coalesce((
    select jsonb_agg(to_jsonb(s) - 'position' - 'problem' - 'fits' - 'is_open' - 'eta' - 'missing'
      || jsonb_build_object('eta_minutes', round(s.eta)::int, 'exact', s.missing = 0) order by s.position)
    from shown s cross join wanted w where s.position <= w."limit"), '[]') as dishes`;

export async function searchDishes(criteria: Criteria): Promise<{ counts: Counts; dishes: FoundDish[] }> {
  const [row] = await db.query(SEARCH, [JSON.stringify(criteria)]);
  return row as { counts: Counts; dishes: FoundDish[] };
}
