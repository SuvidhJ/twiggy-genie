import type { GenieMessage } from '../../src/genie/types.ts';
import { type CardDish, DishCard } from './dish-card.tsx';

type Part = GenieMessage['parts'][number];
type Stop = { title: string; text: string; instead: CardDish[] };

/** The moment the rules stopped something. It is the promise of this app, so it is shown and not only told. */
function stopIn(part: Part): Stop | null {
  if (part.type !== 'dynamic-tool' || part.state !== 'output-available') return null;
  const output = part.output as Record<string, any>;
  const instead = Array.isArray(output.alternatives) ? output.alternatives : [];
  if (output.code === 'ALLERGEN_BLOCKED' && !output.in_cart)
    return { title: `Stopped: it contains ${wordsFor(output.hit)}`, text: RULE, instead };
  if (output.code === 'DIET_BLOCKED' && !output.in_cart)
    return { title: 'Stopped: it does not fit your diet', text: RULE, instead };
  const hidden = output.hidden?.allergen;
  if (part.toolName === 'search_restaurants' && output.total_matches === 0 && hidden > 0)
    return {
      title: `Stopped: ${hidden === 1 ? 'the one dish' : `all ${hidden} dishes`} like that ${hidden === 1 ? 'has' : 'have'} something you avoid`,
      text: RULE,
      instead: [],
    };
  return null;
}
const RULE = 'Our server checks every dish. Nothing written in this chat can switch that off.';
const wordsFor = (allergens: string[] = []) => allergens.join(' and ').replaceAll('_', ' ');

export function Safety({ message, onPick }: { message: GenieMessage; onPick?: (text: string) => void }) {
  const stop = message.parts.map(stopIn).findLast(Boolean);
  if (!stop) return null;
  return (
    <section className="safety" aria-label="Stopped for your safety">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Z" fill="currentColor" />
        <path d="m8.5 12 2.5 2.5 4.5-5" fill="none" stroke="var(--surface)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <div>
        <strong>{stop.title}</strong>
        <p>{stop.text}</p>
      </div>
      {onPick && stop.instead.length > 0 && (
        <div className="dishes" aria-label="You can have these">
          {stop.instead.map(dish => (
            <DishCard key={dish.id} dish={dish} onPick={onPick} />
          ))}
        </div>
      )}
    </section>
  );
}
