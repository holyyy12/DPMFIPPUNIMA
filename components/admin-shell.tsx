'use client';
import Link from 'next/link';
import {
  Bell,
  BookOpen,
  Building2,
  ChartColumn,
  ChartNoAxesCombined,
  CircleGauge,
  ClipboardList,
  ExternalLink,
  FileArchive,
  FileCheck,
  Image,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  ScrollText,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { can, type Capability } from '@/lib/admin-portal';
import { roleLabel } from '@/lib/labels';
import { stopDevicePush } from '@/lib/push-client';
import { useAdminPortal } from './use-admin-portal';

type Entry = readonly [
  href: string,
  label: string,
  icon: typeof LayoutGrid,
  hint?: string,
  needs?: readonly Capability[],
];
const groups = [
  ['', [['/admin/dashboard', 'Dasbor', LayoutGrid]]],
  [
    'Suara mahasiswa',
    [
      ['/admin/ddas', 'D-DAS', Inbox, 'Aspirasi masuk', ['ddas']],
      [
        '/admin/recap',
        'Rekap D-DAS',
        ChartColumn,
        'Angka per periode',
        ['ddas'],
      ],
      ['/admin/comments', 'Komentar', MessageSquare, undefined, ['comments']],
      ['/admin/notifications', 'Notifikasi', Bell],
    ],
  ],
  [
    'Publikasi',
    [
      [
        '/admin/insight',
        'D-SIGHT',
        ChartNoAxesCombined,
        'Berita, kajian, survei',
        ['contentAll'],
      ],
      [
        '/admin/trace',
        'D-TRACE',
        CircleGauge,
        'Laporan dan surat resmi',
        ['contentAll'],
      ],
      ['/admin/archive', 'D-DAR', FileArchive, 'Arsip ORMAWA', ['contentAll']],
      [
        '/admin/approvals',
        'Tulisan Unit',
        FileCheck,
        'Pengajuan dan persetujuan',
        ['approvals'],
      ],
      [
        '/admin/programs',
        'Program Kerja',
        ClipboardList,
        undefined,
        ['contentAll'],
      ],
      ['/admin/media', 'Media', BookOpen, undefined, ['media']],
      ['/admin/site', 'Tampilan Situs', Image, undefined, ['settings']],
    ],
  ],
  [
    'Organisasi',
    [
      [
        '/admin/organization',
        'Pengurus & ORMAWA',
        Building2,
        undefined,
        ['settings', 'superAdmin', 'ormawaPage'],
      ],
      ['/admin/iam', 'Pengguna & Unit', Users, undefined, ['iam']],
      ['/admin/permission', 'Izin Akses', ShieldCheck, undefined, ['iam']],
      ['/admin/audit', 'Riwayat Aktivitas', ScrollText, undefined, ['audit']],
    ],
  ],
] as ReadonlyArray<readonly [string, ReadonlyArray<Entry>]>;
const needs = new Map<string, readonly Capability[] | undefined>([
  ...groups.flatMap(([, entries]) =>
    entries.map((entry) => [entry[0], entry[4]] as const),
  ),
  ['/admin/cms', ['content']],
]);
const names: Record<string, string> = Object.fromEntries(
  groups.flatMap(([, entries]) => entries.map((entry) => entry.slice(0, 2))),
);
names['/admin/cms'] = 'Tulisan';
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const { data, loading, reload } = useAdminPortal();
  const [leaving, setLeaving] = useState(false);
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const role = data.me?.roles?.map((key) => roleLabel(key)).join(', ');
  const displayName = data.me?.name ?? 'Administrator';
  const allowed = (list?: readonly Capability[]) =>
    !list || list.some((ability) => can(data, ability));
  // Until the account is known, only pages open to everyone are listed.
  const menu = groups
    .map(
      ([group, entries]) =>
        [
          group,
          entries.filter(([, , , , list]) => (data.me ? allowed(list) : !list)),
        ] as const,
    )
    .filter(([, entries]) => entries.length);
  const closed = Boolean(data.me) && !allowed(needs.get(pathname));
  const ownPageOnly = can(data, 'ormawaPage') && !can(data, 'settings');
  const label = (href: string, text: string) =>
    href === '/admin/organization' && ownPageOnly ? 'Halaman ORMAWA' : text;
  useEffect(() => {
    if (pathname === '/admin/login' || pathname === '/admin/mfa') return;
    void (async () => {
      try {
        const r = await fetch('/api/admin/auth/session', { cache: 'no-store' });
        // Only a missing session needs a new login. A server problem does not.
        if (r.status === 401) location.assign('/admin/login');
      } catch {
        // Offline: each page already reports that its data cannot be loaded.
      }
    })();
  }, [pathname]);
  useEffect(() => {
    const refresh = () => void reload();
    window.addEventListener('admin:notifications', refresh);
    return () => window.removeEventListener('admin:notifications', refresh);
  }, [reload]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  async function signOut() {
    setLeaving(true);
    try {
      // A signed-out device must not keep receiving admin news.
      await stopDevicePush(true);
      const response = await fetch('/api/admin/auth/logout', {
        method: 'POST',
      });
      if (!response.ok) throw new Error('logout_failed');
      location.assign('/admin/login');
    } catch {
      setLeaving(false);
      alert('Belum berhasil keluar. Periksa koneksi, lalu coba lagi.');
    }
  }
  // Slides one highlight between menu items instead of blinking from A to B.
  useEffect(() => {
    const menu = nav.current;
    if (!menu) return;
    const place = () => {
      const active = menu.querySelector<HTMLElement>('a.active');
      menu.toggleAttribute('data-marker', Boolean(active));
      if (!active) return;
      menu.style.setProperty('--marker-y', `${active.offsetTop}px`);
      menu.style.setProperty('--marker-h', `${active.offsetHeight}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [pathname, loading]);
  if (pathname === '/admin/login' || pathname === '/admin/mfa') return children;
  return (
    <main className={`v4-admin ${open ? 'menu-open' : ''}`}>
      <button
        className="v4-admin-backdrop"
        onClick={() => setOpen(false)}
        aria-label="Tutup menu"
      />
      <aside>
        <header>
          <Link href="/admin/dashboard">
            <img src="/dpm-crest.png" alt="Lambang DPM FIPP UNIMA" />
            <span>
              <b>DPM FIPP UNIMA</b>
              <small>Portal Admin</small>
            </span>
          </Link>
          <button onClick={() => setOpen(false)} aria-label="Tutup menu">
            <X />
          </button>
        </header>
        <div className="v4-admin-profile">
          <span>
            {displayName
              .split(/\s+/)
              .map((x) => x[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <p>
            <b>{displayName}</b>
            {role && <small>{role}</small>}
          </p>
        </div>
        <nav ref={nav}>
          {menu.map(([group, entries]) => (
            <Fragment key={group}>
              {group && <small>{group}</small>}
              {entries.map(([href, text, Icon, hint]) => {
                const active =
                  pathname === href || pathname.startsWith(href + '/');
                return (
                  <Link
                    key={href}
                    href={href}
                    className={active ? 'active' : ''}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <Icon />
                    <span>
                      {label(href, text)}
                      {hint && <small>{hint}</small>}
                    </span>
                    {href === '/admin/notifications' && unread > 0 && (
                      <i>{unread}</i>
                    )}
                  </Link>
                );
              })}
            </Fragment>
          ))}
        </nav>
        <footer>
          <b>DPM FIPP UNIMA</b>
          <small>
            Dewan Perwakilan Mahasiswa
            <br />
            Fakultas Ilmu Pendidikan dan Psikologi
            <br />
            Universitas Negeri Manado
          </small>
        </footer>
      </aside>
      <section>
        <header className="v4-admin-top">
          <div>
            <button onClick={() => setOpen(true)} aria-label="Buka menu">
              <Menu />
            </button>
            <Link href="/admin/dashboard">Dasbor</Link>
            <span>›</span>
            <p>{label(pathname, names[pathname] ?? 'Portal Admin')}</p>
          </div>
          <div>
            <a className="r-top-link" href="/" target="_blank" rel="noreferrer">
              <ExternalLink /> <span>Lihat situs</span>
            </a>
            <button
              onClick={() => location.assign('/admin/notifications')}
              aria-label={
                unread
                  ? `Buka notifikasi, ${unread} belum dibaca`
                  : 'Buka notifikasi'
              }
            >
              <Bell />
              {unread > 0 && <i>{unread}</i>}
            </button>
            <button
              className="r-top-link"
              type="button"
              disabled={leaving}
              onClick={() => void signOut()}
            >
              <LogOut /> <span>{leaving ? 'Keluar…' : 'Keluar'}</span>
            </button>
          </div>
        </header>
        {closed ? (
          <div className="v4-admin-content">
            <section className="v4-panel r-closed">
              <h1>Halaman ini bukan untuk akun Anda</h1>
              <p>
                Peran Anda tidak memakai halaman ini. Hubungi Super Admin bila
                seharusnya bisa.
              </p>
              <Link href="/admin/dashboard">Kembali ke dasbor</Link>
            </section>
          </div>
        ) : (
          children
        )}
        <footer className="v4-admin-foot">
          © 2026 DPM FIPP UNIMA. Semua hak dilindungi.<span>Versi 1.0.0</span>
        </footer>
      </section>
    </main>
  );
}
