'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export function InvitationActivation() {
  const tokens = useRef<Record<string, string>>({});
  const [reset, setReset] = useState(false),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const resetToken = hash.get('reset');
    const accessToken = hash.get('access_token');
    const refreshToken = hash.get('refresh_token');
    if (resetToken) tokens.current = { resetToken };
    else if (accessToken && refreshToken)
      tokens.current = { accessToken, refreshToken };
    // The code leaves the address bar, so it does not stay in the history.
    history.replaceState(null, '', location.pathname);
    const usable = Object.keys(tokens.current).length > 0;
    setReset(Boolean(resetToken) || hash.get('type') === 'recovery');
    setReady(usable);
    if (!usable) setError('Tautan ini tidak lengkap atau sudah kedaluwarsa.');
  }, []);
  return (
    <form
      className="admin-auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (form.get('password') !== form.get('confirm'))
          return setError('Konfirmasi kata sandi belum sama.');
        setBusy(true);
        setError('');
        try {
          const response = await fetch('/api/admin/auth/activate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...tokens.current,
              password: form.get('password'),
            }),
          });
          const body = (await response.json()) as {
            ok: boolean;
            message?: string;
            admin?: boolean;
            session?: Record<string, string>;
          };
          if (body.session) tokens.current = body.session;
          if (!response.ok || !body.ok) throw new Error(body.message);
          tokens.current = {};
          location.replace(body.admin ? '/admin/dashboard' : '/akun');
        } catch (cause) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Belum tersimpan. Coba kembali.',
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>{reset ? 'Buat kata sandi baru' : 'Aktifkan akun Anda'}</h1>
      <p>Setelah disimpan, Anda langsung masuk ke akun Anda.</p>
      {error && (
        <p role="alert" className="form-error-summary">
          {error}
        </p>
      )}
      <label htmlFor="new-password">Kata sandi baru</label>
      <Input
        id="new-password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        required
        disabled={!ready || busy}
      />
      <small>Gunakan sedikitnya 8 karakter.</small>
      <label htmlFor="confirm-password">Ulangi kata sandi</label>
      <Input
        id="confirm-password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        required
        disabled={!ready || busy}
      />
      <Button type="submit" className="native-button" disabled={!ready || busy}>
        {busy ? 'Menyimpan…' : 'Simpan kata sandi'}
      </Button>
      <Link href="/lupa-sandi">Minta tautan baru</Link>
    </form>
  );
}
