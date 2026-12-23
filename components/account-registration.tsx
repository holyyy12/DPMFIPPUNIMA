'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { roleCopy, roleLabel } from '@/lib/labels';
import { useAccount } from './use-account';

const roles = ['chairperson', 'secretary', 'organization_unit', 'ormawa'];

/** Asks for an admin account. A Super Admin decides on it afterwards. */
export function AccountRegistration() {
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ message: string; code: string }>();
  const { account, loading } = useAccount();
  useEffect(() => {
    if (account?.admin) location.replace('/admin/dashboard');
  }, [account]);
  const ormawa = role === 'ormawa';
  if (sent)
    return (
      <section className="admin-auth-card" role="status">
        <h1>Menunggu konfirmasi</h1>
        <p>{sent.message}</p>
        <p>
          Kode pendaftaran Anda: <b>{sent.code}</b>
        </p>
        <p>
          Kirim kode ini ke Super Admin supaya ia tahu pendaftaran ini benar
          dari Anda. Pendaftaran yang tidak dikonfirmasi terhapus setelah 30
          hari.
        </p>
        <Link href="/">Ke halaman depan</Link>
      </section>
    );
  return (
    <form
      className="admin-auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (form.get('password') !== form.get('confirm'))
          return setError('Kedua kata sandi belum sama.');
        setBusy(true);
        setError('');
        try {
          const response = await fetch('/api/admin/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...(account
                ? { member: true }
                : {
                    name: form.get('name'),
                    email: form.get('email'),
                    password: form.get('password'),
                  }),
              role,
              unit: form.get('unit') ?? '',
            }),
          });
          const body = (await response.json()) as {
            ok: boolean;
            message: string;
            code?: string;
          };
          if (body.ok)
            setSent({ message: body.message, code: body.code ?? '' });
          else setError(body.message);
        } catch {
          setError('Belum terkirim. Periksa koneksi, lalu coba lagi.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>Daftar akun pengurus</h1>
      <p>
        Khusus pengurus DPM dan ORMAWA. Super Admin memeriksa pendaftaran
        sebelum akun bisa dipakai.
      </p>
      {error && (
        <p role="alert" className="form-error-summary">
          {error}
        </p>
      )}
      {account ? (
        <p>
          Anda mendaftar dengan akun {account.name} ({account.email}).
        </p>
      ) : (
        <>
          <label htmlFor="register-name">Nama lengkap</label>
          <input
            id="register-name"
            name="name"
            autoComplete="name"
            maxLength={120}
            required
          />
          <label htmlFor="register-email">Email</label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </>
      )}
      <label htmlFor="register-role">Peran Anda</label>
      <select
        id="register-role"
        value={role}
        onChange={(event) => setRole(event.target.value)}
        aria-describedby="register-role-hint"
        required
      >
        <option value="">Pilih peran</option>
        {roles.map((key) => (
          <option key={key} value={key}>
            {roleLabel(key, key)}
          </option>
        ))}
      </select>
      <small id="register-role-hint" aria-live="polite">
        {role && roleCopy(role, '')}
      </small>
      {(ormawa || role === 'organization_unit') && (
        <>
          <label htmlFor="register-unit">
            {ormawa ? 'Nama ORMAWA' : 'Nama komisi atau bidang'}
          </label>
          <input id="register-unit" name="unit" maxLength={120} required />
        </>
      )}
      {!account && (
        <>
          <label htmlFor="register-password">Kata sandi</label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            aria-describedby="register-password-hint"
            required
          />
          <small id="register-password-hint">Sedikitnya 8 karakter.</small>
          <label htmlFor="register-confirm">Ulangi kata sandi</label>
          <input
            id="register-confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
          />
        </>
      )}
      <button
        className="native-button"
        type="submit"
        disabled={busy || loading}
      >
        {busy ? 'Mengirim…' : 'Kirim pendaftaran'}
      </button>
      {!account && (
        <>
          <Link href="/masuk?kembali=/daftar-akun">
            Daftar dengan akun Google
          </Link>
          <small>
            Pernah log in dengan Google memakai email yang sama? Pakai pilihan
            ini.
          </small>
        </>
      )}
    </form>
  );
}
