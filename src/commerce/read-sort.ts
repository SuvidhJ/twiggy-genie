// Reads which dishes should come first, from the user's words or from the `sort` that an assistant sent.
import type { Sort } from './dish-search.ts';

/** Words that ask for the best rated, and words that make it about the place and not the dish. */
const BEST = '(?:best|top|high(?:est|ly)?|popular|famous|trending)(?:[ _-]?(?:rated|rating|reviewed))?';
const PLACE = '(?:restaurants?|places?|spots?|outlets?)';
const BEST_PLACE = new RegExp(
  `\\b${BEST}(?:[ _](?!from\\b|at\\b|in\\b|by\\b)\\w+){0,3}[ _]${PLACE}\\b|\\b${PLACE}[ _](?:by|with|is|are)[ _](?:the )?(?:${BEST}|ratings?)\\b|\\b${PLACE}[ _]rating\\b`,
  'i',
);
const BEST_DISH =
  /\b(?:best|top|high(?:est|ly)?[ _-]?(?:rated|rating)|popular|famous|trending|(?:top|well)[ _-]rated)(?:\b|_)|^(?:by )?rating/i;

/** "The cheapest dosa", "sabse sasta", "jaldi", "top restaurants". Models also send "price", "eta" or "rating". */
export function sortIn(text: string): Sort | null {
  if (/\b(?:cheap\w*|lowest price|least expensive|sast[aei])\b|^(?:by )?price(?!.*(?:desc|high[ _]to))|सस्त/i.test(text))
    return 'cheapest';
  if (
    /\b(?:fast\w*|quick\w*|soonest|earliest|jaldi|asap|urgent\w*|immediately|right away|as soon as possible|in a hurry)\b|^(?:by )?eta\b|\b(?:here|arrives?|comes?|reaches|delivered) first\b|जल्दी/i.test(
      text,
    )
  )
    return 'fastest';
  if (BEST_PLACE.test(text)) return 'best_restaurant';
  return BEST_DISH.test(text) ? 'best_dish' : null;
}
