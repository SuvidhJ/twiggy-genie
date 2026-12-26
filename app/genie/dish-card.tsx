import type { GenieMessage } from '../../src/genie/types.ts';
import { rupees } from '../ui/api.ts';
import { Icon, Spice } from '../ui/icons.tsx';
import { DishArt, tintOf } from './dish-art.tsx';
import { VegMark } from './veg-mark.tsx';

export type CardDish = {
  id: string;
  name: string;
  price: number;
  restaurant?: string;
  veg_type?: string;
  eta_minutes?: number;
  spice_level?: number;
  rating?: number;
  allergens?: string[];
};

/** What a tap on the card says to Genie. Our code answers it, not the model: see src/genie/tapped.ts. */
export const addMessage = ({ name, id }: CardDish) => `Add ${name} (${id})`;

/** A dish to tap. The whole card is the button. */
export const DishCard = ({ dish, onPick }: { dish: CardDish; onPick: (text: string) => void }) => (
  <button type="button" className="dish" onClick={() => onPick(addMessage(dish))}>
    <DishFace dish={dish} />
    <span className="dish-add">Add</span>
  </button>
);

/** The picture and the facts of a dish: the same in the chat and on the menu. */
export const DishFace = ({ dish }: { dish: CardDish }) => (
  <>
    <span className="dish-plate" style={{ background: tintOf(dish.name) }}>
      <DishArt name={dish.name} />
    </span>
    <span className="dish-words">
      <span className="dish-name">
        {dish.veg_type && <VegMark type={dish.veg_type} />}
        {dish.name}
      </span>
      {dish.restaurant && <small>{dish.restaurant}</small>}
      <span className="facts">
        <b>{rupees(dish.price)}</b>
        {dish.eta_minutes !== undefined && (
          <span>
            <Icon name="clock" />
            {dish.eta_minutes} min
          </span>
        )}
        {dish.spice_level !== undefined && <Spice level={dish.spice_level} />}
      </span>
      {dish.allergens && <small>{allergensOf(dish)}</small>}
    </span>
  </>
);

/** What the restaurant says is in it. Never "free of": we only know what is listed. */
export const allergensOf = ({ allergens = [] }: Partial<CardDish>) =>
  allergens.length ? `Contains ${allergens.join(', ').replaceAll('_', ' ')}` : 'No allergens listed';

/** Everything the tools of this reply said about these dishes: time, spice, restaurant. */
export function withDetails(message: GenieMessage, dishes: CardDish[]): CardDish[] {
  const known = new Map<string, CardDish>();
  for (const part of message.parts) {
    if (part.type !== 'dynamic-tool' || part.state !== 'output-available') continue;
    const output = part.output as Record<string, any>;
    for (const places of [output.restaurants, output.together, output.similar, output.instead])
      for (const place of Array.isArray(places) ? places : [])
        for (const dish of place.dishes ?? []) known.set(dish.id, { ...dish, restaurant: place.name });
  }
  return dishes.map(dish => ({ ...dish, ...known.get(dish.id) }));
}
