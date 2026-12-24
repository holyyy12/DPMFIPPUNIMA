import { PolicyPage } from '@/components/policy-page';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/kebijakan/komentar',
    'Aturan komentar',
    'Aturan berkomentar di berita dan kajian DPM FIPP UNIMA.',
  );
export default function Page() {
  return (
    <PolicyPage
      eyebrow="Ketentuan komentar"
      title="Aturan berkomentar"
      lead="Berlaku untuk komentar di berita dan kajian."
    >
      <h2>Yang diperbolehkan</h2>
      <p>
        Tanggapan, pertanyaan, pengalaman, kritik, dan saran yang berkaitan
        dengan tulisannya. Pakai bahasa yang menghormati orang lain.
      </p>
      <h2>Publikasi langsung</h2>
      <p>
        Komentar langsung tampil tanpa menunggu persetujuan admin. Admin
        menghapus komentar yang berisi spam, pelecehan, ancaman, atau data
        pribadi.
      </p>
      <h2>Akun dan nama</h2>
      <p>
        Semua orang bisa membaca komentar. Untuk menulis, log in dulu dengan
        akun Anda. Setiap kali menulis, pilih tampil dengan nama dan foto akun
        atau sebagai Anonim.
      </p>
      <p>
        Pembaca dan admin portal tidak melihat siapa penulis komentar Anonim.
        Hubungannya dengan akun Anda tetap tersimpan di database, supaya Anda
        bisa menghapusnya sendiri.
      </p>
      <h2>Menghapus komentar</h2>
      <p>
        Anda bisa menghapus komentar sendiri kapan saja. Untuk komentar orang
        lain, pakai tombol Laporkan agar admin memeriksanya. Penghapusan oleh
        admin dicatat. Komentar yang sudah dibalas menyisakan penanda, supaya
        balasannya tetap bisa dipahami.
      </p>
    </PolicyPage>
  );
}
