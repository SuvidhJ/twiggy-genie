// Reads the numbers in search text: minutes, stars and rupees. Each phrase is taken out once read, so that
// "30" can never be read as minutes and as rupees.
import type { Understood } from './read-query.ts';

/** Said after a number that is a highest value: "200 max", "30 mins tops". */
const AT_MOST = '(?:max(?:imum)?|tops|at (?:the )?most|(?:or|and) (?:less|below|under|lower|cheaper|within))';
const AT_LEAST = '(?:or|and) (?:above|up|more|higher|better|over|greater)';
const RUPEES = '(?:₹|rs\\.?|inr)';
const UNIT = '(?:rs|inr|rupees|rupaye|bucks)';
const STARS = '(?<![\\d.])([1-5](?:\\.\\d)?)';
const pattern = (source: string) => new RegExp(source, 'g');

const MINUTES = pattern(
  '(?:(?:(?:not? )?more than|less than|under|below|in|within|the next|max(?:imum)?|at most|up ?to) )*' +
    `(\\d{1,3}) ?(?:minutes?|mins?)\\b(?: ${AT_MOST}\\b)?`,
);
/** "Within 40" is minutes: no dish costs as little. "In 20" only at the end, because of "in 20 boxes". */
const BARE_MINUTES = pattern(`\\bwithin (\\d{2})(?! ?(?:\\d|${UNIT}\\b))|\\bin (\\d{2})(?= *(?:$|[,.;!?]))`);

const STARS_BEFORE = pattern(
  `(?:\\b(?:at ?least|min(?:imum)?|above|over|more than) )?(?<!\\btop )${STARS} ?\\+? ?(?:stars?|rating|rated)\\b(?: ${AT_LEAST}\\b)?`,
);
const STARS_AFTER = pattern(
  `(?<!\\b(?:top|best|high|highest|highly) )\\b(?:ratings?|rated|stars?)[ :]*(?:(?:is|of|above|over|at ?least|min(?:imum)?|more than|from|>=?) ?)*${STARS}(?![\\d.]*\\d) ?\\+?(?: ${AT_LEAST}\\b)?`,
);
/** "4.5+" can be nothing else. */
const STARS_ALONE = /\b([1-5]\.\d) ?\+|\b([345])\+(?! ?(?:people|persons|guests))/g;

const RANGE = pattern(
  `(?:between ${RUPEES}? ?\\d{2,5} ?(?:and|to|-)|${RUPEES} ?\\d{2,5} ?(?:to|-|–)) ?${RUPEES}? ?(\\d{2,5})(?: ?${UNIT}\\b)?`,
);
const PRICE_AFTER = pattern(
  '(?:(?:not?|no|nothing) (?:more than|above|over|beyond|exceeding)|(?:dont|do not) (?:go|spend) (?:more than|above|over|beyond)' +
    '|at most|cheaper than|less than|under|below|up ?to|within|max(?:imum)?(?: budget| price)?|budget(?: is| of|:)?|around|about)' +
    ` ?${RUPEES}? ?(\\d{2,5})(?: ?${UNIT}\\b)?`,
);
const PRICE_BEFORE = pattern(
  `${RUPEES}? ?(\\d{2,5}) ?${UNIT}? ?(?:${AT_MOST}\\b|budget\\b|ke andar\\b|(?:ke|se) neeche\\b|se kam\\b|ya (?:usse )?kam\\b|se zyada nahi\\b|tak\\b)`,
);
const LOWEST_PRICE = pattern(
  `\\b(?:at ?least|minimum|above|over|more than) ?${RUPEES}? ?\\d{2,5}(?: ?${UNIT}\\b)?|${RUPEES}? ?\\d{2,5} ?${UNIT}? ?(?:${AT_LEAST})\\b`,
);
const PRICE_ALONE = pattern(`(?:₹|\\b(?:rs\\.?|inr)) ?(\\d{2,5})|(\\d{2,5}) ?${UNIT}\\b`);

/** Puts what it finds into `limits` and returns the rest of the text. */
export function takeNumbers(text: string, limits: Understood): string {
  const take = (what: RegExp, use: (number: number, match: string) => void) => {
    text = text.replace(what, (match, ...groups) => {
      const digits = groups.slice(0, -2).find(group => typeof group === 'string');
      use(Number(digits), match);
      return ' ';
    });
  };
  const minutes = (value: number) => (limits.max_eta_minutes = value);
  const stars = (value: number) => (limits.min_rating = value);
  const rupees = (value: number) => (limits.max_price = value);

  take(/half an hour|aadhe ghante/g, () => minutes(30));
  take(/(?:within |in |under )?\b(?:an|one) hours?\b/g, () => minutes(60));
  take(/(?:within |in |under )?(?<![\d.])(\d(?:\.\d)?) hours?\b/g, hours => minutes(Math.round(60 * hours)));
  take(MINUTES, minutes);
  take(BARE_MINUTES, minutes);
  take(STARS_BEFORE, stars);
  take(STARS_AFTER, stars);
  take(STARS_ALONE, stars);
  take(RANGE, rupees);
  take(PRICE_AFTER, rupees);
  // A lowest price is no filter here. The word stays, so that the search says it was not used.
  text = text.replace(LOWEST_PRICE, ' above ');
  take(PRICE_BEFORE, rupees);
  take(PRICE_ALONE, value => (limits.max_price ??= value));
  return text;
}
