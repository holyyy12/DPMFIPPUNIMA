import Link from 'next/link';
import { PolicyPage } from '@/components/policy-page';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/kebijakan/privasi',
    'Kebijakan privasi',
    'Data yang situs DPM FIPP UNIMA simpan dan siapa yang bisa melihatnya.',
  );
export default function Page() {
  return (
    <PolicyPage
      eyebrow="Kebijakan privasi"
      title="Data yang kami simpan dan siapa yang melihatnya"
      lead="DPM FIPP hanya memakai data untuk layanan yang Anda minta."
    >
      <h2>Aspirasi di D-DAS</h2>
      <p>
        Nama tidak diminta. Isi aspirasi dan kontak disimpan terenkripsi.
        Pengurus DPM yang menangani aspirasi bisa membaca keduanya. Bila
        aspirasi diteruskan ke ORMAWA, ORMAWA itu bisa membaca isi dan
        lampirannya, tetapi tidak melihat kontak Anda.
      </p>
      <p>
        Balasan yang Anda kirim lewat Lacak aspirasi juga terenkripsi dan dibaca
        pengurus yang sama. Penilaian Anda dihitung dalam rekap tanpa nama.
        Hasil aspirasi yang tampil di halaman publik ditulis sendiri oleh DPM,
        tanpa nomor tiket, nama, atau kontak.
      </p>
      <h2>Notifikasi dan email</h2>
      <p>
        Keduanya hanya dikirim bila Anda memilihnya. Pesannya menyebut bahwa ada
        kabar baru, tanpa isi aspirasi. Untuk notifikasi, kami menyimpan alamat
        pengiriman yang dibuat browser Anda. Matikan kapan saja dari tempat Anda
        menyalakannya, atau lewat tautan di bagian bawah email.
      </p>
      <h2>Akun mahasiswa</h2>
      <p>
        Akun hanya diperlukan untuk berkomentar, dan masuknya lewat Google. Kami
        menerima nama, email, dan foto profil dari Google, tanpa kata sandinya.
        Foto dari Google tidak kami tampilkan. Anda bisa mengganti nama dan
        memasang foto sendiri di halaman akun.
      </p>
      <p>
        Mengirim dan melacak aspirasi tidak memerlukan akun, dan aspirasi tidak
        dihubungkan dengan akun Anda walaupun Anda sedang log in.
      </p>
      <h2>Komentar dan survei</h2>
      <p>
        Nama dan foto akun tampil di komentar yang tidak Anda kirim sebagai
        Anonim. Pada komentar Anonim, pembaca dan admin portal tidak melihat
        penulisnya, tetapi database tetap mencatat akunnya. Hanya pengelola
        database yang bisa membuka catatan itu. Survei hanya menampilkan jumlah
        pilihan.
      </p>
      <h2>Pencegahan kiriman beruntun</h2>
      <p>
        Aspirasi, balasan, komentar, survei, dan percobaan log in dibatasi
        jumlahnya dalam waktu singkat. Untuk menghitungnya, alamat internet atau
        akun Anda diubah menjadi kode acak yang berganti setiap hari dan dihapus
        setelah satu hari. Kode itu tidak dihubungkan dengan aspirasi Anda.
      </p>
      <h2>Melihat atau menghapus data Anda</h2>
      <p>
        Kirim permintaan lewat <Link href="/kontak">kontak DPM</Link>. Kami akan
        memastikan dulu bahwa data itu milik Anda.
      </p>
    </PolicyPage>
  );
}
