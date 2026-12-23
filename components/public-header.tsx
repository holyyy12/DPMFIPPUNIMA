'use client';
import Link from 'next/link';
import { Menu, Search, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from './avatar';
import { useAccount } from './use-account';
import { usePublicPortal } from './use-public-portal';

const links = [
  ['/', 'Beranda'],
  ['/tentang', 'Tentang'],
  ['/program', 'Program kerja'],
  ['/ddas', 'D-DAS', 'Aspirasi'],
  ['/d-sight', 'D-SIGHT', 'Berita, kajian, survei'],
  ['/d-trace', 'D-TRACE', 'Laporan & surat resmi'],
  ['/d-dar', 'D-DAR', 'Arsip ORMAWA'],
] as ReadonlyArray<readonly [string, string, string?]>;
export function PublicHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  const active = (href: string) =>
    href === '/' ? pathname === href : pathname.startsWith(href);
  const { account, loading } = useAccount();
  const { data } = usePublicPortal();
  const home = data.settings['site.home'] as { logo?: string } | undefined;
  return (
    <header className={open ? 'v5-header menu-open' : 'v5-header'}>
      <div className="v5-shell v5-navbar">
        <Link href="/" className="v5-brand" onClick={() => setOpen(false)}>
          <img
            src={home?.logo ?? '/dpm-crest.png'}
            alt="Lambang DPM FIPP UNIMA"
          />
          <span>
            <b>DPM FIPP UNIMA</b>
            <small>Dewan Perwakilan Mahasiswa</small>
          </span>
        </Link>
        <nav className={open ? 'open' : ''} aria-label="Navigasi utama">
          {links.map(([href, label, hint]) => (
            <Link
              href={href}
              key={href}
              className={active(href) ? 'active' : ''}
              aria-current={active(href) ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              <span>
                {label}
                {hint && <small>{hint}</small>}
              </span>
            </Link>
          ))}
          <Link
            href="/search"
            className="r-nav-find"
            onClick={() => setOpen(false)}
          >
            <span>Cari</span>
          </Link>
        </nav>
        <Link href="/search" className="r-nav-search" aria-label="Cari">
          <Search />
        </Link>
        {account ? (
          <Link
            href="/akun"
            className="r-account-link"
            aria-label={`Akun ${account.name}`}
            title={account.name}
          >
            <Avatar name={account.name} src={account.avatar} />
          </Link>
        ) : (
          <Link
            href={`/masuk?kembali=${encodeURIComponent(pathname)}`}
            className="r-login"
            data-loading={loading || undefined}
          >
            Log In
          </Link>
        )}
        <button
          className="v5-menu"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? 'Tutup menu' : 'Buka menu'}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
