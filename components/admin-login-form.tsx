'use client';
import Link from 'next/link';
import { useState } from 'react';
import { GoogleButton } from './google-button';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';

export function AdminLoginForm({ google }: { google: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  return (
    <form
      className="admin-auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError('');
        const data = new FormData(event.currentTarget);
        try {
          const response = await fetch('/api/admin/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: data.get('email'),
              password: data.get('password'),
            }),
          });
          const result = (await response.json()) as {
            ok: boolean;
            message?: string;
          };
          if (!response.ok || !result.ok)
            throw new Error(result.message ?? 'Login gagal.');
          window.location.assign('/admin/dashboard');
        } catch (reason) {
          setError(
            reason instanceof TypeError || reason instanceof SyntaxError
              ? 'Koneksi ke layanan terputus. Coba lagi sebentar lagi.'
              : reason instanceof Error
                ? reason.message
                : 'Belum berhasil masuk. Coba lagi.',
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <span className="admin-auth-icon">
        <ShieldCheck />
      </span>
      <h1>Masuk ke portal admin</h1>
      <p>Gunakan email dan kata sandi akun pengurus Anda.</p>
      {error && (
        <div role="alert" className="form-error-summary">
          {error}
        </div>
      )}
      {google && (
        <>
          <GoogleButton back="/admin/dashboard" />
          <span className="r-or">atau pakai email</span>
        </>
      )}
      <label htmlFor="admin-email">Email</label>
      <input
        id="admin-email"
        name="email"
        type="email"
        autoComplete="username"
        required
      />
      <label htmlFor="admin-password">Kata sandi</label>
      <div className="r-secret">
        <input
          id="admin-password"
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          minLength={8}
          required
        />
        <button
          type="button"
          aria-label={
            visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
          }
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <button className="native-button" type="submit" disabled={pending}>
        <KeyRound />
        {pending ? 'Memeriksa…' : 'Masuk'}
      </button>
      <Link href="/lupa-sandi">Lupa kata sandi</Link>
      <Link href="/daftar-akun">Daftar akun pengurus</Link>
      <small>
        Baru mendaftar? Akun bisa dipakai setelah dikonfirmasi Super Admin.
      </small>
    </form>
  );
}
