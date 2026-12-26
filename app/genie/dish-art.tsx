// A small picture for every dish, in the style of the thali on the first page. The dataset has no photos, and a stock
// photo would promise food that we have not seen.
import { memo, type ReactNode } from 'react';
import { BOWLS } from './art/dishes/bowls.tsx';
import { CHINESE } from './art/dishes/chinese.tsx';
import { COAST } from './art/dishes/coast.tsx';
import { CURRIES } from './art/dishes/curries.tsx';
import { TINTS, type Dish, type Dishes } from './art/dishes/dish.ts';
import { RICE } from './art/dishes/rice.tsx';
import { SOUTH } from './art/dishes/south.tsx';
import { STREET } from './art/dishes/street.tsx';
import { SWEETS } from './art/dishes/sweets.tsx';
import { Gravy } from './art/food.tsx';
import { Coriander } from './art/garnish.tsx';
import { Steel } from './art/ware.tsx';

const DISHES: Dishes = { ...SOUTH, ...RICE, ...CURRIES, ...CHINESE, ...STREET, ...SWEETS, ...BOWLS, ...COAST };

/** A dish we have no picture for: something warm in a bowl, and nothing that could be a wrong promise. */
const ANY: Dish = {
  tint: 'sand',
  art: () => (
    <>
      <Steel />
      <Gravy r={34} edge="#a8590c" fill="#e8982a" light="#ffc964" />
      <Coriander
        at={[
          [46, 46],
          [55, 50],
          [48, 56],
        ]}
        size={6}
      />
    </>
  ),
};

/** "Masala Dosa (Large)" is a masala dosa. */
const dishOf = (name: string) =>
  DISHES[
    name
      .replace(/\s*\(.*$/, '')
      .trim()
      .toLowerCase()
  ] ?? ANY;

/** The colour for the tile behind the dish: one for the light page and one for the dark. */
export const tintOf = (name: string): string => TINTS[dishOf(name).tint];

/** Each dish is drawn once: a menu shows the same few dishes from many restaurants. */
const drawn = new Map<Dish, ReactNode>();
function pictureOf(dish: Dish) {
  if (!drawn.has(dish)) drawn.set(dish, dish.art());
  return drawn.get(dish);
}

/** Decoration only: the name beside it says what it is. */
export const DishArt = memo(function DishArt({ name }: { name: string }) {
  return (
    <svg className="dish-art" viewBox="0 0 100 100" aria-hidden="true">
      {pictureOf(dishOf(name))}
    </svg>
  );
});
