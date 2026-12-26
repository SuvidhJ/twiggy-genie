'use client';
import { useSearchParams } from 'next/navigation';

export type View = 'chat' | 'cart' | 'menu';

/**
 * What covers the chat, kept in the address: Back closes it, a reload keeps it, and a link can open it.
 * `at` is the restaurant whose whole menu is open.
 */
export function useView() {
  const params = useSearchParams();
  const asked = params.get('view');
  const open: View = asked === 'menu' || asked === 'cart' ? asked : 'chat';
  const at = open === 'menu' ? (params.get('at') ?? '') : '';

  const show = (view: View, restaurant = '') => {
    if (view === open && restaurant === at) return;
    const query = new URLSearchParams({ ...(view !== 'chat' && { view }), ...(restaurant && { at: restaurant }) });
    window.history.pushState({ opened: true, from: open }, '', query.size ? `/genie?${query}` : '/genie');
  };
  /** One step back. Someone who came by a link has no step to go back to. */
  const close = () => {
    if (window.history.state?.opened) window.history.back();
    else window.history.replaceState(null, '', at ? '/genie?view=menu' : '/genie');
  };
  /** To the chat, from wherever this was opened. */
  const leave = () => {
    if (window.history.state?.from === 'cart') show('chat');
    else close();
  };
  return { open, at, show, close, leave };
}
