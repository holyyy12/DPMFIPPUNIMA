import { useCallback, useEffect, useState } from 'react';

/** One browser holds one push address, shared by the admin and reporter side. */
export type Receipt = { ticket: string; secret: string };
const flag = (admin: boolean) =>
  admin ? 'dpm:notifikasi-admin' : 'dpm:notifikasi-aspirasi';

const remembered = (admin: boolean) => {
  try {
    return localStorage.getItem(flag(admin)) === '1';
  } catch {
    return false;
  }
};
const remember = (admin: boolean, on: boolean) => {
  try {
    if (on) localStorage.setItem(flag(admin), '1');
    else localStorage.removeItem(flag(admin));
  } catch {
    /* Private windows may refuse storage; the subscription still works. */
  }
};
const supported = () =>
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;
const needsHomeScreen = () =>
  !supported() &&
  /iPhone|iPad|Macintosh/.test(navigator.userAgent) &&
  navigator.maxTouchPoints > 1;
const bytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (char) =>
    char.charCodeAt(0),
  );
const text = (buffer: ArrayBuffer | null) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer ?? new ArrayBuffer(0))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function serverKey() {
  const response = await fetch('/api/push', { cache: 'no-store' });
  return ((await response.json()) as { key: string | null }).key;
}
async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration?.pushManager.getSubscription() ?? null;
}

async function subscribe(key: string, receipt?: Receipt) {
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  if (subscription && text(subscription.options.applicationServerKey) !== key) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes(key),
  });
  const response = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: {
        p256dh: text(subscription.getKey('p256dh')),
        auth: text(subscription.getKey('auth')),
      },
      receipt,
    }),
  });
  const body = (await response.json()) as { ok: boolean; message?: string };
  if (!response.ok || !body.ok)
    throw new Error(body.message ?? 'Notifikasi belum bisa diaktifkan.');
}

/** Stops news for this device. Used by the switch and when an admin signs out. */
export async function stopDevicePush(admin: boolean) {
  if (!supported() || !remembered(admin)) return;
  const subscription = await currentSubscription();
  if (subscription) {
    const response = await fetch('/api/push', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint, admin }),
    });
    if (!response.ok)
      throw new Error('Notifikasi belum bisa dimatikan. Coba lagi.');
  }
  remember(admin, false);
}

type State =
  | 'checking'
  | 'unavailable'
  | 'home-screen'
  | 'blocked'
  | 'off'
  | 'on';

export function useDevicePush(receipt?: Receipt) {
  const admin = !receipt;
  const [state, setState] = useState<State>('checking');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      const found = await serverKey().catch(() => null);
      if (!active) return;
      if (!found) return setState('unavailable');
      setKey(found);
      if (needsHomeScreen()) return setState('home-screen');
      if (!supported()) return setState('unavailable');
      if (Notification.permission === 'denied') return setState('blocked');
      if (!admin || !remembered(true) || Notification.permission !== 'granted')
        return setState('off');
      setState('on');
      // Browsers renew their push address from time to time, so send it again.
      await subscribe(found).catch(() => undefined);
    })();
    return () => {
      active = false;
    };
  }, [admin, receipt?.ticket]);

  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await task();
    } catch (cause) {
      setProblem(
        cause instanceof Error && !(cause instanceof DOMException)
          ? cause.message
          : 'Browser ini belum bisa menerima notifikasi. Coba browser lain.',
      );
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    state,
    busy,
    problem,
    enable: () =>
      run(async () => {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          setState(permission === 'denied' ? 'blocked' : 'off');
          return;
        }
        await subscribe(key, receipt);
        remember(admin, true);
        setState('on');
      }),
    disable: () =>
      run(async () => {
        await stopDevicePush(admin);
        setState('off');
      }),
  };
}
