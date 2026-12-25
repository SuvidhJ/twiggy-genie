// Finds a restaurant named in search text, such as "Chaat Hub 1" in "what does Chaat Hub 1 have?".
import { db } from '../db.ts';

type Place = { id: string; name: string; city: string; is_open: boolean };
export type NamedPlace =
  | { kind: 'none' }
  /** One open restaurant in the user's city: search only its menu, for the rest of the text. */
  | { kind: 'found'; place: Place; rest: string }
  /** It cannot be used. `reason` says why, and `similar` lists places with that name in the user's city. */
  | { kind: 'problem'; reason: string; similar: Omit<Place, 'city'>[] };

const plain = (text: string) =>
  ` ${text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()} `;
const withoutNumber = (name: string) => name.replace(/ \d+$/, '');

export async function findPlace(text: string, city: string): Promise<NamedPlace> {
  const said = plain(text);
  // Names are matched as whole words: "Biryani Co" must not match inside "Biryani (Combo)".
  const sharingName = (await db.query(
    `select id, name, city, is_open from restaurants
    where position(' ' || lower(regexp_replace(name, ' [0-9]+$', '')) || ' ' in $1) > 0
    order by id`,
    [said],
  )) as Place[];
  if (!sharingName.length) return { kind: 'none' };

  const place = sharingName.find(candidate => said.includes(plain(candidate.name)));
  if (place) {
    if (place.city !== city) return problem(`${place.name} is in ${place.city}, not in the user's city, ${city}.`);
    if (!place.is_open) return problem(`${place.name} is closed and cannot take orders.`);
    return { kind: 'found', place, rest: removeName(text, place.name) };
  }

  const similar = sharingName
    .filter(candidate => candidate.city === city)
    .map(({ id, name, is_open }) => ({ id, name, is_open }))
    .slice(0, 8);
  const shared = withoutNumber(sharingName[0]!.name);
  if (!similar.length) return problem(`No ${shared} restaurant is in the user's city, ${city}.`);
  const gaveNumber = new RegExp(` ${shared.toLowerCase()} \\d+ `).test(said);
  return problem(
    `${gaveNumber ? 'No restaurant has exactly that name.' : 'Several restaurants share that name.'} Ask which one, by its full name.`,
    similar,
  );
}

const problem = (reason: string, similar: Omit<Place, 'city'>[] = []): NamedPlace => ({
  kind: 'problem',
  reason,
  similar,
});

const removeName = (text: string, name: string) =>
  text.toLowerCase().replace(new RegExp(name.toLowerCase().split(' ').join('[^a-z0-9]+')), ' ');
