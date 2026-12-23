'use client';
import Link from 'next/link';
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="error-page">
      <section>
        <span>Terjadi kendala</span>
        <h1>Halaman gagal dimuat</h1>
        <p>
          Yang sudah Anda isi tidak dikirim ulang. Coba lagi atau kembali ke
          beranda.
        </p>
        <div>
          <button className="native-button" onClick={reset}>
            Coba lagi
          </button>
          <Link className="native-button outline" href="/">
            Beranda
          </Link>
        </div>
      </section>
    </main>
  );
}
