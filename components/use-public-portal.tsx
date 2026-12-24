'use client';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  emptyPublicPortal,
  type PublicPortalSnapshot,
} from '@/lib/public-portal';

type Portal = { data: PublicPortalSnapshot; loading: boolean; error: string };

const PortalContext = createContext<Portal>({
  data: emptyPublicPortal,
  loading: true,
  error: '',
});

async function fetchPortal() {
  const response = await fetch('/api/public/portal', { cache: 'no-store' });
  const payload = (await response.json()) as {
    ok: boolean;
    data?: PublicPortalSnapshot;
    message?: string;
  };
  if (!response.ok || !payload.ok || !payload.data)
    throw new Error(payload.message ?? 'Data publik tidak tersedia.');
  return payload.data;
}

/**
 * One copy of the public data for every page. The server sends it along with
 * the first page, so the content is there at once; moving to another page
 * shows that copy and refreshes it in the background.
 */
export function PublicPortalProvider({
  initial,
  children,
}: {
  initial: PublicPortalSnapshot | null;
  children: React.ReactNode;
}) {
  const [portal, setPortal] = useState<Portal>({
    data: initial ?? emptyPublicPortal,
    loading: !initial,
    error: '',
  });
  const fresh = useRef(Boolean(initial));
  const pathname = usePathname();

  useEffect(() => {
    if (fresh.current) {
      fresh.current = false;
      return;
    }
    if (pathname.startsWith('/admin')) return;
    let current = true;
    fetchPortal().then(
      (data) => {
        if (current) setPortal({ data, loading: false, error: '' });
      },
      (reason: unknown) => {
        if (!current) return;
        const error =
          reason instanceof Error
            ? reason.message
            : 'Data publik tidak tersedia.';
        // Data that is already on screen is better than an error message.
        setPortal((now) =>
          now.data === emptyPublicPortal
            ? { data: emptyPublicPortal, loading: false, error }
            : now,
        );
      },
    );
    return () => {
      current = false;
    };
  }, [pathname]);

  return (
    <PortalContext.Provider value={portal}>{children}</PortalContext.Provider>
  );
}

export const usePublicPortal = () => useContext(PortalContext);
