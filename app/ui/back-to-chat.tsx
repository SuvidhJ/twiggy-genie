'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from './api.ts';

/** Only for visitors who are already signed in. */
export function BackToChat() {
  const [isSignedIn, setSignedIn] = useState(false);
  useEffect(() => {
    void api('GET', '/api/auth/get-session').then(({ data }) => setSignedIn(Boolean(data?.user)));
  }, []);
  return isSignedIn ? <Link href="/genie">Back to my chat</Link> : null;
}
