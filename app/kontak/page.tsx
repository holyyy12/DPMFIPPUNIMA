import Link from 'next/link';
import { PolicyPage } from '@/components/policy-page';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/kontak',
    'Kontak',
    'Email, Instagram, dan alamat DPM FIPP UNIMA.',
  );

export default function Page() {
  return (
    <PolicyPage
      eyebrow="Kontak"
      title="Hubungi DPM FIPP"
      lead="Kirim keluhan atau usulan lewat D-DAS supaya Anda bisa melacaknya."
    >
      <h2>Email</h2>
      <p>
        <a href="mailto:dpmfippunima@gmail.com">dpmfippunima@gmail.com</a>
      </p>
      <h2>Instagram</h2>
      <p>
        <a
          href="https://www.instagram.com/dpm_fipp_unima/"
          target="_blank"
          rel="noreferrer"
        >
          @dpm_fipp_unima
        </a>
      </p>
      <h2>Alamat</h2>
      <p>
        Kampus FIPP Universitas Negeri Manado, Jl. Kampus Kaaten, Matani Satu,
        Kota Tomohon, Sulawesi Utara, 95362
      </p>
      <h2>Aspirasi mahasiswa</h2>
      <p>
        <Link href="/ddas#kirim-aspirasi">Kirim aspirasi</Link> atau{' '}
        <Link href="/ddas#lacak-aspirasi">lacak aspirasi</Link> yang sudah
        dikirim. Jangan menulis kode pelacakan di email atau Instagram.
      </p>
      <h2>Keadaan darurat</h2>
      <p>
        Pengurus tidak memantau situs ini sepanjang waktu. Bila keselamatan
        seseorang terancam, hubungi petugas kampus atau polisi.
      </p>
    </PolicyPage>
  );
}
