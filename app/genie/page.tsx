'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SavedChat } from '../../src/genie/chat-store.ts';
import { type Answer, api } from '../ui/api.ts';
import type { SavedProfile } from '../ui/profile-form.tsx';
import { Cart } from './cart.tsx';
import { Chat } from './chat.tsx';
import { EVERYTHING, Menu } from './menu.tsx';
import { isActive, stageName } from './orders.tsx';
import { useGenie } from './use-genie.ts';
import { useLive } from './use-live.ts';

type Loaded = { profile: SavedProfile; cuisines: string[]; chat: SavedChat | null };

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
    setLoaded({ profile: profile.data.profile, cuisines: profile.data.cuisines, chat: chat.data.chat });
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

function Shop({ profile, cuisines, chat, onNewChat }: Loaded & { onNewChat: () => void }) {
  const live = useLive();
  const genie = useGenie(chat);
  /** On a phone, one of these covers the chat. */
  const [open, setOpen] = useState<'chat' | 'cart' | 'menu'>('chat');
  const [asked, setAsked] = useState(EVERYTHING);
  const [changing, setChanging] = useState(false);
  const count = live?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  const order = live?.orders.find(isActive);
  const progress = order && `${stageName(order.status)}, ${order.minutes_left} min`;
  useEffect(() => {
    document.title = progress ? `${progress} · Twiggy Genie` : 'Twiggy Genie';
  }, [progress]);

  // What they typed on the first page is their first message. Taken out first, so that it is sent once.
  const { send } = genie;
  const first = useRef(send);
  useEffect(() => {
    const craving = sessionStorage.getItem('craving');
    sessionStorage.removeItem('craving');
    if (craving && !chat) first.current(craving);
  }, [chat]);

  const startNew = () => {
    if (genie.isReplying) void genie.stop();
    onNewChat();
  };
  const review = async () => {
    setOpen('chat');
    await genie.review();
  };
  /** Their own change to the cart: an open order card shows the new total by itself. */
  const change = async (run: () => Promise<Answer>) => {
    setChanging(true);
    const answer = await run();
    if (genie.confirm && answer.ok && !answer.data.code) await genie.review();
    setChanging(false);
    return answer;
  };
  const again = (text: string) => {
    setOpen('chat');
    send(text);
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
      <Chat genie={genie} live={live} profile={profile} isChanging={changing} />
      {open === 'menu' && (
        // A new key when the diet or the allergies change: the old list has dishes that no longer fit.
        <Menu
          key={`${live?.diet} ${live?.avoid}`}
          asked={asked}
          onAsk={setAsked}
          onChange={change}
          onClose={() => setOpen('chat')}
          items={live?.items ?? []}
          avoid={live?.avoid ?? []}
          cuisines={cuisines}
        />
      )}
      <Cart
        live={live}
        busy={genie.isReplying || genie.finishing}
        onChange={change}
        onReview={review}
        onBrowse={() => setOpen('menu')}
        onAgain={again}
        onClose={() => setOpen('chat')}
      />
      <button
        type="button"
        className="cart-bar"
        onClick={() => setOpen('cart')}
        hidden={open === 'cart' || !(count || live?.orders.length)}
      >
        <span>
          {count
            ? `${count} item${count === 1 ? '' : 's'} from ${live?.restaurant?.name}`
            : progress
              ? `Your order: ${progress}`
              : 'Your orders'}
        </span>
        <span>{count ? 'View cart' : 'View'}</span>
      </button>
    </div>
  );
}
