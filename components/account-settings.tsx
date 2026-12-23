'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Account } from '@/lib/account';
import { stopDevicePush } from '@/lib/push-client';
import { Avatar } from './avatar';
import { setAccount, useAccount } from './use-account';

/**
 * Crops to a square of 320 px. Drawing it again also drops the place and
 * device details that phones store inside a photo.
 */
async function shrink(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  canvas
    .getContext('2d')!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      320,
      320,
    );
  image.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PHOTO'))),
      'image/jpeg',
      0.85,
    ),
  );
}

export function AccountSettings() {
  const { account, loading } = useAccount();
  useEffect(() => {
    if (!loading && !account) location.replace('/masuk?kembali=/akun');
  }, [account, loading]);
  if (!account)
    return (
      <section className="v5-shell r-account">
        <p role="status">Memuat akun…</p>
      </section>
    );
  return <Settings account={account} />;
}

function Settings({ account }: { account: Account }) {
  const [name, setName] = useState(account.name);
  const [photo, setPhoto] = useState<Blob>();
  const [preview, setPreview] = useState(account.avatar);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const changed =
    name.trim() !== account.name ||
    Boolean(photo) ||
    preview !== account.avatar;
  return (
    <section className="v5-shell r-account">
      <h1>Akun saya</h1>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData();
          form.set('name', name);
          if (photo) form.set('photo', photo, 'foto.jpg');
          else if (!preview) form.set('removePhoto', 'yes');
          setBusy(true);
          setResult(undefined);
          try {
            const response = await fetch('/api/account', {
              method: 'PUT',
              body: form,
            });
            const body = (await response.json()) as {
              ok: boolean;
              message: string;
              data?: Account;
            };
            if (body.ok && body.data) {
              setAccount(body.data);
              setName(body.data.name);
              setPreview(body.data.avatar);
              setPhoto(undefined);
            }
            setResult(body);
          } catch {
            setResult({
              ok: false,
              message: 'Belum tersimpan. Periksa koneksi, lalu coba lagi.',
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="r-account-photo">
          <Avatar name={name || account.name} src={preview} />
          <div>
            <label className="r-file">
              {preview ? 'Ganti foto' : 'Pasang foto profil'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  if (!file) return;
                  setResult(undefined);
                  try {
                    const small = await shrink(file);
                    setPhoto(small);
                    setPreview(URL.createObjectURL(small));
                  } catch {
                    setResult({
                      ok: false,
                      message: 'Foto ini tidak bisa dibaca. Pilih foto lain.',
                    });
                  }
                  input.value = '';
                }}
              />
            </label>
            {preview && (
              <button
                type="button"
                onClick={() => {
                  setPhoto(undefined);
                  setPreview(null);
                }}
              >
                Hapus foto
              </button>
            )}
          </div>
        </div>
        <label htmlFor="account-name">Nama</label>
        <input
          id="account-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          minLength={2}
          maxLength={60}
          required
        />
        <small>
          Nama dan foto tampil di komentar yang tidak Anda kirim sebagai Anonim.
        </small>
        <span className="r-account-label">Email</span>
        <p>{account.email}</p>
        {result && (
          <p
            role={result.ok ? 'status' : 'alert'}
            className={result.ok ? 'r-filled' : 'form-error-summary'}
          >
            {result.message}
          </p>
        )}
        <button
          className="native-button"
          type="submit"
          disabled={busy || !changed}
        >
          {busy ? 'Menyimpan…' : 'Simpan'}
        </button>
      </form>
      <div className="r-account-more">
        {account.admin ? (
          <>
            <Link href="/admin/dashboard">Buka Portal Admin</Link>
            <Link href="/lupa-sandi">Ganti kata sandi</Link>
          </>
        ) : account.waiting ? (
          <p>Pendaftaran pengurus Anda menunggu konfirmasi Super Admin.</p>
        ) : null}
        <button
          type="button"
          onClick={async () => {
            try {
              // A signed-out device must not keep receiving admin news.
              if (account.admin) await stopDevicePush(true);
              const response = await fetch('/api/admin/auth/logout', {
                method: 'POST',
              });
              if (!response.ok) throw new Error();
              location.assign('/');
            } catch {
              setResult({
                ok: false,
                message: 'Belum berhasil keluar. Coba lagi.',
              });
            }
          }}
        >
          Keluar
        </button>
      </div>
    </section>
  );
}
