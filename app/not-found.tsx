import Link from 'next/link';
import { PublicFooter } from '@/components/public-footer';
import { RouteLine } from '@/components/route-line';
import { PublicHeader } from '@/components/public-header';
export default function NotFound() {
  return (
    <main>
      <PublicHeader />
      <section className="info-hero">
        <RouteLine />
        <div className="shell">
          <span className="form-eyebrow">404</span>
          <h1>Halaman tidak ditemukan</h1>
          <p>
            Alamatnya salah, atau DPM sudah menarik halaman ini. Coba cari
            judulnya.
          </p>
          <div className="not-found-actions">
            <Link className="native-button" href="/search">
              Cari di situs
            </Link>
            <Link className="native-button outline" href="/">
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}
