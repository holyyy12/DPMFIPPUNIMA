'use client';
import Link from 'next/link';
import {
  Archive,
  CalendarCheck,
  FileText,
  House,
  Landmark,
  type LucideIcon,
  Megaphone,
  Menu,
  Newspaper,
  Search,
  X,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from './avatar';
import { useAccount } from './use-account';
import { usePublicPortal } from './use-public-portal';

type NavItem = {
  href: string;
  label: string;
  /** Shorter name for the phone bar, where seven items share one row. */
  short?: string;
  hint?: string;
  Icon: LucideIcon;
};
const links: ReadonlyArray<NavItem> = [
  { href: '/', label: 'Beranda', Icon: House },
  { href: '/tentang', label: 'Tentang', Icon: Landmark },
  {
    href: '/program',
    label: 'Program kerja',
    short: 'Program',
    Icon: CalendarCheck,
  },
  { href: '/ddas', label: 'D-DAS', hint: 'Aspirasi', Icon: Megaphone },
  {
    href: '/d-sight',
    label: 'D-SIGHT',
    hint: 'Berita, kajian, survei',
    Icon: Newspaper,
  },
  {
    href: '/d-trace',
    label: 'D-TRACE',
    hint: 'Laporan & surat resmi',
    Icon: FileText,
  },
  { href: '/d-dar', label: 'D-DAR', hint: 'Arsip ORMAWA', Icon: Archive },
];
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
    <>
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
            {links.map(({ href, label, hint }) => (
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
      {/* Phones: outside the header, whose own effects would trap a fixed bar. */}
      <nav className="r-dock" aria-label="Navigasi utama">
        {links.map(({ href, label, short, hint, Icon }) => (
          <Link
            href={href}
            key={href}
            className={active(href) ? 'active' : ''}
            aria-current={active(href) ? 'page' : undefined}
            aria-label={hint ? `${label}, ${hint}` : label}
          >
            <span>
              <Icon aria-hidden />
            </span>
            {short ?? label}
          </Link>
        ))}
      </nav>
    </>
  );
}
