'use client';
import { useEffect, useState } from 'react';
import type { Account } from '@/lib/account';

// One answer per page load, shared by the header, comments and account page.
let known: Account | null | undefined;
let running: Promise<void> | undefined;
const listeners = new Set<() => void>();

export function setAccount(next: Account | null) {
  known = next;
  listeners.forEach((listener) => listener());
}
function load() {
  running ??= fetch('/api/account', { cache: 'no-store' })
    .then((response) => response.json() as Promise<{ data?: Account | null }>)
    .then((body) => setAccount(body.data ?? null))
    .catch(() => setAccount(null))
    .finally(() => {
      running = undefined;
    });
}

/** Who is signed in on this device, or null for a visitor. */
export function useAccount() {
  const [account, show] = useState(known);
  useEffect(() => {
    const update = () => show(known);
    listeners.add(update);
    if (known === undefined) load();
    else update();
    return () => void listeners.delete(update);
  }, []);
  return { account: account ?? null, loading: account === undefined };
}
