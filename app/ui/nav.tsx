'use client';
import Link from 'next/link';
import { Icon, type IconName } from './icons.tsx';
import { Mark } from './mark.tsx';

export type Place = 'chat' | 'menu' | 'cart' | 'orders' | 'connect' | 'safety' | 'profile';
type Stop = { place: Place; label: string; icon: IconName; href: string };

const STOPS: Stop[] = [
  { place: 'chat', label: 'Genie', icon: 'chat', href: '/genie' },
  { place: 'menu', label: 'Menu', icon: 'utensils', href: '/genie?view=menu' },
  { place: 'cart', label: 'Cart', icon: 'bag', href: '/genie?view=cart' },
  { place: 'orders', label: 'Orders', icon: 'receipt', href: '/orders' },
  { place: 'connect', label: 'Connect', icon: 'plug', href: '/connect' },
  { place: 'safety', label: 'Safety', icon: 'shield', href: '/safety' },
  { place: 'profile', label: 'Profile', icon: 'user', href: '/profile' },
];

type Props = {
  current: Place;
  /** Dishes in the cart. */
  count?: number;
  /** On the chat page these open beside or over the chat, without loading a page. */
  onShow?: (view: 'chat' | 'menu' | 'cart') => void;
};

/**
 * The way around: a rail at the side on a computer, tabs at the bottom on a phone. The cart is a tab only on a phone,
 * because on a computer it is always in sight; Connect and Safety are only in the rail, and linked from the profile.
 */
export const Nav = ({ current, count = 0, onShow }: Props) => (
  <nav className="rail" aria-label="Main">
    <Link href="/" className="rail-mark" aria-label="Twiggy Genie, first page">
      <Mark />
    </Link>
    {STOPS.map(({ place, label, icon, href }) => (
      <Link
        key={place}
        href={href}
        className={`stop to-${place}`}
        aria-current={current === place ? 'page' : undefined}
        onClick={event => {
          if (!onShow || (place !== 'chat' && place !== 'menu' && place !== 'cart')) return;
          if (event.metaKey || event.ctrlKey) return; // a new tab was asked for
          event.preventDefault();
          onShow(place);
        }}
      >
        <Icon name={icon} />
        {label}
        {place === 'cart' && count > 0 && (
          <b>
            {count}
            <span className="unseen"> {count === 1 ? 'item' : 'items'}</span>
          </b>
        )}
      </Link>
    ))}
  </nav>
);
