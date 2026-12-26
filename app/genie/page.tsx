'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { SavedChat } from '../../src/genie/chat-store.ts';
import { api } from '../ui/api.ts';
import type { SavedProfile } from '../ui/profile-form.tsx';
import { Cart } from './cart.tsx';
import { Chat } from './chat.tsx';
import { Menu } from './menu.tsx';
import { useGenie } from './use-genie.ts';
import { useLive } from './use-live.ts';

type Loaded = { profile: SavedProfile; chat: SavedChat | null };

export default function GeniePage() {
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [chats, setChats] = useState(0);

  const load = useCallback(async () => {
    setFailed(false);
    const [profile, chat] = await Promise.all([api('GET', '/api/profile'), api('GET', '/api/chat')]);
    if (profile.status === 401) return router.replace('/');
    if (!profile.ok || !chat.ok) return setFailed(true); // a short outage is not a sign-out
    if (!profile.data.profile) return router.replace('/profile');
    setLoaded({ profile: profile.data.profile, chat: chat.data.chat });
  }, [router]);
  useEffect(() => {
    void load();
  }, [load]);

  // A new key makes everything about the old chat go, also a reply that is still arriving.
  const startNew = () => {
    setLoaded({ ...loaded!, chat: null });
    setChats(chats + 1);
  };
  if (loaded) return <Shop key={chats} {...loaded} onNewChat={startNew} />;
  return (
    <main className="page">
      {failed ? (
        <p className="problem" role="alert">
          We could not reach the server.{' '}
          <button type="button" onClick={load}>
            Try again
          </button>
        </p>
      ) : (
        <p>Opening your chat…</p>
      )}
    </main>
  );
}

function Shop({ profile, chat, onNewChat }: Loaded & { onNewChat: () => void }) {
  const live = useLive();
  const genie = useGenie(chat);
  /** On a phone, one of these covers the chat. */
  const [open, setOpen] = useState<'chat' | 'cart' | 'menu'>('chat');
  const [asked, setAsked] = useState({ query: '' });
  const count = live?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  const startNew = () => {
    if (genie.isReplying) void genie.stop();
    onNewChat();
  };
  const review = async () => {
    setOpen('chat');
    await genie.review();
  };

  return (
    <div className="shop" data-open={open}>
      <header className="bar">
        <Link href="/" className="brand">
          Twiggy Genie
        </Link>
        <nav>
          <button
            type="button"
            className="plain"
            aria-pressed={open === 'menu'}
            onClick={() => setOpen(open === 'menu' ? 'chat' : 'menu')}
          >
            Menu
          </button>
          <button type="button" className="plain" onClick={startNew}>
            New chat
          </button>
          <Link href="/profile">Profile</Link>
        </nav>
      </header>
      <Chat genie={genie} live={live} profile={profile} />
      {open === 'menu' && (
        // A new key when the diet or the allergies change: the old list has dishes that no longer fit.
        <Menu key={`${live?.diet} ${live?.avoid}`} asked={asked} onAsk={setAsked} onClose={() => setOpen('chat')} />
      )}
      <Cart live={live} onReview={review} onClose={() => setOpen('chat')} />
      <button type="button" className="cart-bar" onClick={() => setOpen('cart')} hidden={!count || open !== 'chat'}>
        <span>
          {count} item{count === 1 ? '' : 's'} from {live?.restaurant?.name}
        </span>
        <span>View cart</span>
      </button>
    </div>
  );
}
