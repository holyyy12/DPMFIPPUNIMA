import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import {
  emptyPublicPortal,
  type PublicPortalSnapshot,
} from '@/lib/public-portal';
import { contentType } from '@/lib/labels';
import { supabaseRpc } from '@/lib/supabase/rest';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/search',
    'Cari',
    'Cari berita, dokumen, program kerja, dan layanan DPM FIPP UNIMA.',
  );

/** Services people look for by everyday words instead of their acronyms. */
const services = [
  [
    '/ddas',
    'Kirim atau lacak aspirasi',
    'aspirasi keluhan lapor laporan aduan saran usul d-das ddas lacak tiket status kode',
  ],
  ['/d-sight#survei', 'Isi survei', 'survei survey polling suara pilih isu'],
  [
    '/d-sight',
    'Kajian, survei, dan berita',
    'kajian riset analisis berita d-sight',
  ],
  [
    '/d-trace',
    'Laporan dan surat resmi DPM',
    'laporan kinerja notulen dokumen surat resmi keputusan transparansi d-trace',
  ],
  [
    '/d-dar',
    'Arsip ORMAWA',
    'arsip dokumen unduh berkas ad/art adart gbhk gbho konsideran musyawarah d-dar',
  ],
  ['/program', 'Program kerja', 'program kerja kegiatan proker progres'],
  ['/ormawa', 'Organisasi mahasiswa', 'ormawa organisasi bem himpunan ukm'],
  [
    '/tentang',
    'Tentang DPM dan pengurus',
    'tentang struktur anggota pengurus ketua sekretaris komisi filosofi logo profil',
  ],
  ['/kontak', 'Kontak DPM', 'kontak alamat email telepon hubungi instagram'],
] as const;

function contentHref(type: string | undefined, slug: string) {
  if (type === 'program') return `/program/${slug}`;
  if (type === 'd-trace') return '/d-trace';
  if (type === 'd-dar') return '/d-dar';
  return `/berita/${slug}`;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? '').trim().toLowerCase();
  const type = (params.type ?? '').trim().toLowerCase();
  let snapshot: PublicPortalSnapshot = emptyPublicPortal;
  let unavailable = false;
  try {
    snapshot = await supabaseRpc<PublicPortalSnapshot>(
      'get_public_portal_snapshot',
      {},
      { noStore: true },
    );
  } catch {
    unavailable = true;
  }
  const results = snapshot.contents.filter(
    (item) =>
      (!query ||
        `${item.title} ${item.summary} ${item.content_type ?? ''}`
          .toLowerCase()
          .includes(query)) &&
      (!type || item.content_type === type),
  );
  const words = query.split(/\s+/).filter((word) => word.length > 2);
  const pages = type
    ? []
    : services.filter(([, title, keywords]) =>
        words.some((word) =>
          `${title} ${keywords}`.toLowerCase().includes(word),
        ),
      );
  const hero = params.q?.trim()
    ? `Hasil untuk “${params.q.trim()}”`
    : 'Cari di portal DPM';
  return (
    <main>
      <PublicHeader />
      <section className="listing-hero">
        <div className="shell">
          <h1>{hero}</h1>
          <form className="listing-search" action="/search">
            <Search />
            <label className="sr-only" htmlFor="search-q">
              Cari publikasi
            </label>
            <input
              id="search-q"
              name="q"
              defaultValue={params.q}
              placeholder="Contoh: aspirasi, beasiswa, laporan kinerja"
            />
            <button type="submit">Cari</button>
          </form>
        </div>
      </section>
      <section className="shell search-results">
        {pages.length > 0 && (
          <nav className="r-services" aria-label="Halaman terkait">
            {pages.map(([href, title]) => (
              <Link href={href} key={href}>
                {title} <ArrowRight />
              </Link>
            ))}
          </nav>
        )}
        {unavailable ? (
          <div className="empty-state">
            <h2>Publikasi belum bisa dicari</h2>
            <p>
              Koneksi ke data publikasi sedang terganggu. Muat ulang halaman ini
              beberapa saat lagi.
            </p>
          </div>
        ) : results.length ? (
          <p>{results.length} publikasi ditemukan</p>
        ) : (
          <div className="empty-state">
            <h2>
              {query
                ? 'Tidak ada publikasi yang cocok'
                : 'Belum ada publikasi yang diterbitkan'}
            </h2>
            {query && (
              <>
                <p>Periksa ejaan atau gunakan kata yang lebih umum.</p>
                <Link href="/berita">Lihat semua publikasi</Link>
              </>
            )}
          </div>
        )}
        {results.map((item) => {
          const href = contentHref(item.content_type, item.slug);
          return (
            <article key={item.id}>
              <span>{contentType(item.content_type ?? '') ?? 'Publikasi'}</span>
              <h2>
                <Link href={href}>{item.title}</Link>
              </h2>
              <p>{item.summary}</p>
              <Link href={href}>
                Buka <ArrowRight />
              </Link>
            </article>
          );
        })}
      </section>
      <PublicFooter />
    </main>
  );
}
