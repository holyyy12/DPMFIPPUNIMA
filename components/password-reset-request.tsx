'use client';
import { useState } from 'react';
import Link from 'next/link';

export function PasswordResetRequest() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  return (
    <form
      className="admin-auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        const email = new FormData(event.currentTarget).get('email');
        setBusy(true);
        setResult(undefined);
        try {
          const response = await fetch('/api/admin/auth/reset', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          });
          setResult(await response.json());
        } catch {
          setResult({
            ok: false,
            message: 'Belum terkirim. Periksa koneksi, lalu coba lagi.',
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>Lupa kata sandi</h1>
      <p>Kami kirim tautan untuk membuat kata sandi baru ke email akun Anda.</p>
      {result &&
        (result.ok ? (
          <p role="status" className="r-filled">
            {result.message}
          </p>
        ) : (
          <p role="alert" className="form-error-summary">
            {result.message}
          </p>
        ))}
      <label htmlFor="reset-email">Email</label>
      <input
        id="reset-email"
        name="email"
        type="email"
        autoComplete="username"
        required
      />
      <button className="native-button" type="submit" disabled={busy}>
        {busy ? 'Mengirim…' : 'Kirim tautan'}
      </button>
      <Link href="/admin/login">Kembali ke halaman log in</Link>
    </form>
  );
}
