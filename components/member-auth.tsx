import Link from 'next/link';
import { GoogleButton } from './google-button';

/** Students only log in with Google, so every address is proven to be theirs. */
export function MemberAuth({
  back,
  google,
  failed,
}: {
  back: string;
  google: boolean;
  failed: boolean;
}) {
  return (
    <section className="admin-auth-card">
      <h1>Log In</h1>
      <p>
        Pakai akun Google Anda untuk berkomentar dan mengatur profil. Akun
        dibuat otomatis saat pertama kali masuk.
      </p>
      {failed && (
        <p role="alert" className="form-error-summary">
          Belum berhasil masuk dengan Google. Coba lagi.
        </p>
      )}
      {google ? (
        <GoogleButton back={back} />
      ) : (
        <p role="status" className="form-error-summary">
          Log in dengan Google sedang tidak tersedia. Coba lagi nanti.
        </p>
      )}
      <small>
        Kami menyimpan nama dan email Anda.{' '}
        <Link href="/kebijakan/privasi">Baca kebijakan privasi</Link>
      </small>
      <Link href="/admin/login">Pengurus masuk lewat Portal Admin</Link>
    </section>
  );
}
