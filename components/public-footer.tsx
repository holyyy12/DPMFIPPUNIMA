import Link from 'next/link';

export function PublicFooter() {
  return (
    <footer className="r-footer">
      <div className="shell footer-grid">
        <div>
          <Link href="/" className="r-footer-brand">
            <img src="/dpm-crest.png" alt="" />
            <span>
              <strong>DPM FIPP UNIMA</strong>
              <small>Dewan Perwakilan Mahasiswa</small>
            </span>
          </Link>
          <p>
            Fakultas Ilmu Pendidikan dan Psikologi, Universitas Negeri Manado
          </p>
        </div>
        <div>
          <b>Layanan</b>
          <Link href="/ddas#kirim-aspirasi">Kirim aspirasi</Link>
          <Link href="/ddas#lacak-aspirasi">Lacak aspirasi</Link>
          <Link href="/d-sight#survei">Isi survei</Link>
          {/*
          <Link href="https://median.co/share/pwokpqq#apk">
            Download Aplikasi DPM FIPP
          </Link>
          */}
        </div>
        <div>
          <b>Informasi</b>
          <Link href="/berita">Publikasi</Link>
          <Link href="/program">Program kerja</Link>
          <Link href="/d-trace">Laporan dan surat resmi</Link>
          <Link href="/ormawa">ORMAWA</Link>
        </div>
        <div>
          <b>Kontak</b>
          <a href="mailto:dpmfippunima@gmail.com">dpmfippunima@gmail.com</a>
          <a
            href="https://www.instagram.com/dpm_fipp_unima/"
            target="_blank"
            rel="noreferrer"
          >
            Instagram @dpm_fipp_unima
          </a>
          <a
            href="https://www.google.com/maps/place/8R7W%2B3JP,+Matani+Satu,+Kec.+Tomohon+Tengah,+Kota+Tomohon,+Sulawesi+Utara/@1.3128091,124.8464812,21z/data=!4m14!1m7!3m6!1s0x32876ca73a7920a9:0xf4642be711c18fe5!2sFakultas+Ilmu+Pendidikan+dan+Psikologi+UNIMA!8m2!3d1.3131933!4d124.8459334!16s%2Fg%2F1hm37b055!3m5!1s0x32876ca7462ff247:0x205d4b5b39951139!8m2!3d1.3127302!4d124.8465933!16s%2Fg%2F11sgvyjmlr?entry=ttu&g_ep=EgoyMDI2MDgzMC4wIKXMDSoASAFQAw%3D%3D"
            target="_blank"
            rel="noreferrer"
          >
            Jl. Kampus Kaaten, Matani Satu, Kota Tomohon, Sulawesi Utara 95362
          </a>
          <Link href="/kontak">Semua kontak</Link>
        </div>
      </div>
      <div className="shell r-footer-end">
        <span>© 2026 DPM FIPP UNIMA</span>
        <nav aria-label="Kebijakan dan portal">
          <Link href="/kebijakan/privasi">Privasi</Link>
          <Link href="/kebijakan/komentar">Aturan komentar</Link>
          <Link href="/admin/login">Portal Admin</Link>
        </nav>
        <a
          href="https://www.instagram.com/hhholyyy_/"
          target="_blank"
          rel="noreferrer"
        >
          Developed by @hhholyyy_
        </a>
      </div>
    </footer>
  );
}
