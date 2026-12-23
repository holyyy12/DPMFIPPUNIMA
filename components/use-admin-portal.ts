'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPortalSnapshot, emptyAdminPortal } from '@/lib/admin-portal';

/** Browsers report lost connections in English; say it plainly instead. */
function describe(cause: unknown, fallback: string) {
  if (cause instanceof TypeError || cause instanceof SyntaxError)
    return 'Koneksi ke layanan terputus. Periksa internet, lalu coba lagi.';
  return cause instanceof Error ? cause.message : fallback;
}

export function useAdminPortal() {
  const [data, setData] = useState<AdminPortalSnapshot>(emptyAdminPortal);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const loaded = useRef(false);

  const reload = useCallback(async () => {
    // Later refreshes stay silent so the page does not jump after each save.
    if (!loaded.current) {
      setLoading(true);
      setError('');
      setFailed(false);
    }
    try {
      const response = await fetch('/api/admin/portal', { cache: 'no-store' });
      const body = (await response.json()) as {
        ok: boolean;
        data?: AdminPortalSnapshot;
        message?: string;
      };
      if (!response.ok || !body.ok || !body.data)
        throw new Error(body.message || 'Gagal memuat data.');
      setData({ ...emptyAdminPortal, ...body.data });
      loaded.current = true;
      setFailed(false);
    } catch (cause) {
      if (!loaded.current) setFailed(true);
      setError(
        loaded.current
          ? 'Data terbaru belum termuat. Muat ulang halaman untuk melihatnya.'
          : describe(cause, 'Data belum bisa dimuat.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const send = useCallback(
    async (
      action: string,
      payload: Record<string, unknown>,
      success: string,
    ) => {
      setError('');
      setMessage('');
      let body: { ok: boolean; message?: string; data?: { id?: string } };
      try {
        const response = await fetch('/api/admin/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload }),
        });
        body = (await response.json()) as typeof body;
        if (!response.ok || !body.ok)
          throw new Error(body.message || 'Perubahan belum tersimpan.');
      } catch (cause) {
        const detail = describe(cause, 'Perubahan belum tersimpan.');
        setError(detail);
        throw new Error(detail);
      }
      setMessage(body.message || success);
      await reload();
      if (action.startsWith('notification.'))
        window.dispatchEvent(new Event('admin:notifications'));
      return body.data;
    },
    [reload],
  );
  const runAction = useCallback(
    (
      action: string,
      payload: Record<string, unknown> = {},
      success = 'Perubahan tersimpan.',
    ) => {
      const result = send(action, payload, success);
      // The notice already shows the failure to callers that do not handle it.
      result.catch(() => undefined);
      return result;
    },
    [send],
  );

  return {
    data,
    loading,
    error,
    failed,
    message,
    reload,
    runAction,
    setMessage,
    setError,
  };
}
