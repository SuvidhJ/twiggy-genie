// Three dishes for right now: the weather and the time of day choose what comes first. They never loosen a safety rule.
import { CITY_CENTRES } from '../auth/profile-input.ts';
import { loadShopper } from '../commerce/shopper.ts';
import { db } from '../db.ts';

const WEATHER_URL = process.env.WEATHER_URL ?? 'https://api.open-meteo.com/v1/forecast';
const KEEP_MS = 30 * 60_000;
const TRY_AGAIN_MS = 2 * 60_000;

// ---------- Weather, by Open-Meteo.com (CC BY 4.0). Only city centres are sent, never an address.

export type Weather = { temp: number; rain: boolean };
let kept: { until: number; cities: Record<string, Weather> } = { until: 0, cities: {} };
let asking: Promise<void> | null = null;

/** Null when the service is slow or away: then the time of day decides alone. */
async function weatherIn(city: string): Promise<Weather | null> {
  if (Date.now() > kept.until)
    await (asking ??= askWeather().finally(() => {
      asking = null;
    }));
  return kept.cities[city] ?? null;
}

/** All cities in one call. */
async function askWeather() {
  const names = Object.keys(CITY_CENTRES);
  const places = Object.values(CITY_CENTRES);
  const query = new URLSearchParams({
    latitude: places.map(place => place.lat).join(),
    longitude: places.map(place => place.lng).join(),
    current: 'apparent_temperature,precipitation,weather_code',
    timezone: 'Asia/Kolkata',
  });
  try {
    const list = (await (
      await fetch(`${WEATHER_URL}?${query}`, { signal: AbortSignal.timeout(1000) })
    ).json()) as any[];
    const cities = Object.fromEntries(names.map((name, i) => [name, readWeather(list[i].current)]));
    kept = { until: Date.now() + KEEP_MS, cities };
  } catch {
    kept = { until: Date.now() + TRY_AGAIN_MS, cities: {} };
  }
}

function readWeather({ apparent_temperature: temp, precipitation, weather_code: code }: any): Weather {
  if (typeof temp !== 'number') throw new Error('unexpected weather');
  const isRainCode = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95; // drizzle, rain, showers, thunder
  return { temp: Math.round(temp), rain: precipitation > 0 || isRainCode };
}

// ---------- One rule wins: rain, heat, cold, then the time of day

type Mood = { why: string; cuisines: string[]; spice: [least: number, most: number] };

/** Several cuisines in order, because no cuisine is sold in all six cities. */
export function moodFor(hour: number, weather: Weather | null, city: string): Mood {
  const now = weather ? ` It's ${weather.temp}°C in ${city}.` : '';
  if (weather?.rain)
    return {
      why: `It's raining in ${city}. Something hot and crisp?`,
      cuisines: ['Street Food', 'Chinese', 'South Indian', 'Biryani', 'North Indian'],
      spice: [2, 5],
    };
  if (weather && weather.temp >= 35)
    return {
      why: `It's ${weather.temp}°C in ${city}. Something light?`,
      cuisines: ['Healthy', 'Desserts', 'South Indian'],
      spice: [0, 2],
    };
  if (weather && weather.temp <= 18)
    return {
      why: `It's ${weather.temp}°C in ${city}. Something hot?`,
      cuisines: ['North Indian', 'Chinese', 'South Indian', 'Biryani', 'Street Food'],
      spice: [2, 5],
    };
  if (hour >= 7 && hour < 11)
    return {
      why: `Good morning.${now} Breakfast?`,
      cuisines: ['South Indian', 'Street Food', 'North Indian', 'Healthy'],
      spice: [0, 2],
    };
  if (hour >= 12 && hour < 15)
    return {
      why: `Lunch time.${now}`,
      cuisines: ['Biryani', 'North Indian', 'South Indian', 'Healthy', 'Chinese'],
      spice: [0, 5],
    };
  if (hour >= 16 && hour < 19)
    return {
      why: `Snack time.${now}`,
      cuisines: ['Street Food', 'South Indian', 'Chinese', 'Desserts', 'Healthy'],
      spice: [0, 5],
    };
  if (hour >= 22 || hour < 4)
    return {
      why: `Late craving?${now}`,
      cuisines: ['Desserts', 'Chinese', 'Biryani', 'Healthy', 'South Indian'],
      spice: [0, 5],
    };
  return { why: `Popular in ${city} now.${now}`, cuisines: [], spice: [0, 5] };
}

// Three different dishes this user may have and order now, best fit first.
const IDEAS = `
  with fitting as (
    select distinct on (split_part(d.name, ' (', 1)) d.id, d.name, d.price, r.name as restaurant, d.rating,
      d.veg_type, d.spice_level, d.allergens,
      array_position($5::text[], r.cuisine) as place, d.spice_level between $6 and $7 as right_spice
    from dishes d join restaurants r on r.id = d.restaurant_id
    where r.city = $1 and r.is_open and dish_problem(d, $2, $3) is null and d.price <= coalesce($4, d.price)
    order by split_part(d.name, ' (', 1), right_spice desc, place nulls last, d.rating desc, d.id
  )
  select id, name, price, restaurant, veg_type, spice_level, allergens from fitting order by right_spice desc, place nulls last, rating desc, id limit 3`;

const hourInIndia = (at: Date) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(at)) %
  24;

export async function ideasFor(userId: string, at = new Date()) {
  const { city, diet, avoid, budget } = await loadShopper(userId);
  const { why, cuisines, spice } = moodFor(hourInIndia(at), await weatherIn(city), city);
  return { why, dishes: await db.query(IDEAS, [city, diet, avoid, budget, cuisines, ...spice]) };
}
