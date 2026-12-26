'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { SavedChat } from '../../src/genie/chat-store.ts';
import { type Answer, api } from '../ui/api.ts';
import type { SavedProfile } from '../ui/profile-form.tsx';
import { Cart } from './cart.tsx';
import { Chat } from './chat.tsx';
import { EVERYTHING, Menu } from './menu.tsx';
import { isActive, stageName } from './orders.tsx';
import { useGenie } from './use-genie.ts';
import { useLive } from './use-live.ts';
import { useView } from './use-view.ts';

type Loaded = { profile: SavedProfile; cuisines: string[]; isGuest: boolean; chat: SavedChat | null };

/** The page is built ahead of time, and only the browser knows the address with its ?view=. */
export default function GeniePage() {
  return (
    <Suspense>
      <Genie />
    </Suspense>
  );
}

function Genie() {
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
    const { cuisines, account } = profile.data;
    setLoaded({ profile: profile.data.profile, cuisines, isGuest: account.is_guest, chat: chat.data.chat });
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

function Shop({ profile, cuisines, isGuest, chat, onNewChat }: Loaded & { onNewChat: () => void }) {
  const { live, isLost } = useLive();
  const genie = useGenie(chat);
  /** On a phone, one of these covers the chat. */
  const { open, at, show, close, leave } = useView();
  const [asked, setAsked] = useState(EVERYTHING);
  const [changing, setChanging] = useState(false);
  const count = live?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  const order = live?.orders.find(isActive);
  const progress = order && `${stageName(order.status)}, ${order.minutes_left} min`;
  useEffect(() => {
    document.title = progress ? `${progress} · Twiggy Genie` : 'Twiggy Genie';
  }, [progress]);

  // What they typed on the first page, or an old order they want again. Taken out first, so that it is sent once.
  // While an earlier reply is still being written, it waits.
  const { send, finishing } = genie;
  const sendNow = useRef(send);
  useEffect(() => {
    sendNow.current = send;
  });
  useEffect(() => {
    if (finishing) return;
    const craving = sessionStorage.getItem('craving');
    sessionStorage.removeItem('craving');
    if (craving) sendNow.current(craving);
  }, [finishing]);

  // On a phone the button that opened the cart is gone now, so the keyboard goes on from its heading.
  useEffect(() => {
    if (open === 'cart') document.querySelector<HTMLElement>('.cart h2')?.focus({ preventScroll: true });
  }, [open]);

  const startNew = () => {
    if (genie.isReplying) void genie.stop();
    show('chat');
    onNewChat();
  };
  // After "Review order" the keyboard goes on from the new card, once that is on the page and the chat is in sight.
  const { confirm } = genie;
  const cardBefore = useRef<string | null>(null);
  useEffect(() => {
    if (cardBefore.current === null || open !== 'chat' || !confirm) return;
    if (confirm.confirmation_id === cardBefore.current) return;
    cardBefore.current = null;
    document.querySelector<HTMLElement>('.ticket h2')?.focus({ preventScroll: true });
  }, [open, confirm]);
  const review = async () => {
    cardBefore.current = confirm?.confirmation_id ?? '';
    show('chat');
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
    show('chat');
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
            onClick={() => show(open === 'menu' ? 'chat' : 'menu')}
          >
            Menu
          </button>
          <button type="button" className="plain" onClick={startNew}>
            New chat
          </button>
          <Link href="/profile">Profile</Link>
        </nav>
      </header>
      <main>
        <h1 className="unseen">Chat with Genie</h1>
        <Chat genie={genie} live={live} isLost={isLost} profile={profile} isChanging={changing} />
        {open === 'menu' && (
          // A new key when the diet or the allergies change: the old list has dishes that no longer fit.
          <Menu
            key={`${live?.diet} ${live?.avoid}`}
            asked={asked}
            onAsk={setAsked}
            onChange={change}
            at={at}
            onOpen={id => show('menu', id)}
            onClose={close}
            onLeave={leave}
            items={live?.items ?? []}
            avoid={live?.avoid ?? []}
            cuisines={cuisines}
          />
        )}
      </main>
      <Cart
        live={live}
        busy={genie.isReplying || genie.finishing}
        onChange={change}
        onReview={review}
        onBrowse={() => show('menu')}
        onAgain={again}
        onClose={close}
        isGuest={isGuest}
      />
      <button
        type="button"
        className="cart-bar"
        onClick={() => show('cart')}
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
