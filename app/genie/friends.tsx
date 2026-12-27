'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, messageOf } from '../ui/api.ts';
import { Icon } from '../ui/icons.tsx';
import type { Live } from './use-live.ts';

/** The host's side of a group order: the link, who joined, and the end of it. */
export function Friends({ live }: { live: Live }) {
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const friends = live.friends.length;
  const isOpen = live.group_open;
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  const open = useCallback(async () => {
    const answer = await api('POST', '/api/group', { action: 'open' });
    if (!answer.ok) return setNote(messageOf(answer));
    // After the #, so that the code never reaches a server log.
    setLink(`${location.origin}/g#${answer.data.code}`);
    setNote('');
  }, []);
  // After a reload: opening an open group gives the same link again.
  useEffect(() => {
    if (isOpen) void open();
    else {
      setLink('');
      setNote('');
    }
  }, [isOpen, open]);

  /** After its hour a link is dead, but the friends' dishes are still in the cart. A new group starts without them. */
  const openNew = () => {
    if (
      !friends ||
      window.confirm('Start a new group order? The friends of the last one and their dishes leave the cart.')
    )
      void open();
  };
  async function end() {
    if (friends && !window.confirm('End the group order? Your friends and their dishes will be removed.')) return;
    const answer = await api('POST', '/api/group', { action: 'end' });
    setNote(answer.ok ? '' : messageOf(answer));
  }
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setNote('Link copied.'),
      () => setNote('Select the link and copy it.'),
    );
  const share = () =>
    navigator.share({ title: 'Order with me', text: 'Add your dishes to our order:', url: link }).catch(() => {}); // they closed it
  const undecided = live.friends.filter(name => !live.items.some(item => item.by === name));

  if (!isOpen)
    return (
      <div className="friends">
        <button type="button" onClick={openNew}>
          <Icon name="friends" />
          Order with friends
        </button>
        {note && (
          <p className="problem" role="alert">
            {note}
          </p>
        )}
      </div>
    );
  return (
    <section className="friends" aria-label="Group order">
      <h3>Order with friends</h3>
      <p>Send this link. Friends add their own dishes, and you pay. It works for an hour.</p>
      <div className="copy">
        <input readOnly value={link} aria-label="Link for your friends" onFocus={event => event.target.select()} />
        <button type="button" onClick={copy}>
          Copy link
        </button>
        {canShare && (
          <button type="button" onClick={share}>
            Share
          </button>
        )}
      </div>
      <p>
        {live.friends.length ? `${live.friends.join(', ')} joined.` : 'Nobody has joined yet.'}
        {undecided.length > 0 && ` No dishes yet: ${undecided.join(', ')}.`}
      </p>
      {note && <p role="status">{note}</p>}
      <button type="button" className="plain" onClick={end}>
        End group order
      </button>
    </section>
  );
}
