'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  History,
  Image,
  LockKeyhole,
  Plus,
  Save,
  Search,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { OrganizationEditor, PeriodEditor } from './organization-editor';
import { can } from '@/lib/admin-portal';
import { activityLabel, permissionCopy, roleLabel } from '@/lib/labels';
import { downloadCsv } from '@/lib/csv';
import { fileFromDataUrl, shrinkPhoto } from '@/lib/shrink-photo';
import { uploadFiles } from './admin-rework';
import { AdminNotice } from './admin-notice';
import { DevicePush } from './device-push';
import { useAdminPortal } from './use-admin-portal';
import { useLeaveWarning } from './use-leave-warning';

type OrganizationMember = {
  id: number;
  role: string;
  name: string;
  unit: string;
  image: string;
};

function Title({
  title,
  copy,
  action = 'Simpan Perubahan',
  onAction,
  actionDisabled = false,
}: {
  title: string;
  copy: string;
  action?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}) {
  return (
    <header className="v4-admin-title">
      <div>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {action && (
        <div>
          <button
            type="button"
            className="primary"
            onClick={onAction}
            disabled={actionDisabled}
          >
            {action}
          </button>
        </div>
      )}
    </header>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article>
      <span>
        <Icon />
      </span>
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

const sitePages = [
  ['/tentang', 'Tentang'],
  ['/ddas', 'D-DAS, kirim aspirasi'],
  ['/program', 'Program kerja'],
  ['/d-sight', 'D-SIGHT, kajian dan survei'],
  ['/d-sight#survei', 'Survei'],
  ['/berita', 'Berita'],
  ['/d-trace', 'D-TRACE, laporan'],
  ['/d-dar', 'D-DAR, arsip'],
  ['/ormawa', 'ORMAWA'],
  ['/kontak', 'Kontak'],
] as const;

/** Picks a page by name; a custom address that is already saved stays listed. */
function PagePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {!sitePages.some(([href]) => href === value) && (
        <option value={value}>{value || 'Pilih halaman'}</option>
      )}
      {sitePages.map(([href, label]) => (
        <option key={href} value={href}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function SiteContentAdmin() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const stored = data.settings['site.home'] as
    | Partial<{
        title: string;
        subtitle: string;
        paragraph: string;
        image: string;
        logo: string;
        favicon: string;
        socialPreview: string;
        aboutPhoto: string;
        ormawaLogo: string;
        publicationThumbnail: string;
        cta1: string;
        cta1Href: string;
        cta2: string;
        cta2Href: string;
      }>
    | undefined;
  const [form, setForm] = useState({
    title: 'DPM FIPP UNIMA',
    subtitle: 'Representasi, Aspirasi, Legislasi, dan Pengawasan Mahasiswa.',
    paragraph:
      'DPM FIPP UNIMA membawa aspirasi mahasiswa ke fakultas. Kirim keluhan atau usulan Anda, lalu pantau perkembangannya dengan nomor tiket.',
    image: '/dpm-2026-2027-crop.webp',
    logo: '/dpm-crest.png',
    favicon: '/favicon-dpm.png',
    socialPreview: '/dpm-2026-2027-crop.webp',
    aboutPhoto: '/dpm-2026-2027-crop.webp',
    ormawaLogo: '/dpm-crest.png',
    publicationThumbnail: '/dpm-2026-2027-crop.webp',
    cta1: 'Jelajahi DPM',
    cta1Href: '/tentang',
    cta2: 'Kirim Aspirasi',
    cta2Href: '/ddas',
  });
  const [assetMessage, setAssetMessage] = useState('');
  const [assetError, setAssetError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  useLeaveWarning(dirty);
  useEffect(() => {
    if (stored) setForm((current) => ({ ...current, ...stored }));
  }, [JSON.stringify(stored)]);
  const field = (key: keyof typeof form, value: string) => {
    setDirty(true);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const uploadAsset = async (key: keyof typeof form, file?: File) => {
    if (!file) return;
    setAssetMessage('');
    setAssetError('');
    if (file.size > 20 * 1024 * 1024)
      return setAssetError('Ukuran gambar maksimal 20 MB.');
    setUploading(true);
    try {
      const body = new FormData();
      body.set('file', file);
      body.set('bucket', 'public-media');
      body.set('alt', `Aset ${String(key)}`);
      const response = await fetch('/api/admin/media', {
        method: 'POST',
        body,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        data?: { publicUrl: string };
        message?: string;
      };
      if (!response.ok || !payload.ok || !payload.data?.publicUrl)
        return setAssetError(payload.message || 'Gambar belum terunggah.');
      field(key, payload.data.publicUrl);
      setAssetMessage('Gambar siap. Tekan Simpan perubahan untuk memakainya.');
    } catch {
      setAssetError('Gambar belum terunggah. Periksa koneksi, lalu coba lagi.');
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="v4-admin-content v5-admin-workspace">
      <Title
        title="Tampilan Situs"
        copy="Ubah tulisan, foto, tombol beranda, dan logo. Perubahan tampil di situs setelah disimpan."
        action={uploading ? 'Mengunggah gambar…' : 'Simpan perubahan'}
        actionDisabled={uploading || !dirty}
        onAction={() =>
          void runAction(
            'setting.save',
            { namespace: 'site', key: 'home', value: form, isPublic: true },
            'Tampilan situs sudah diperbarui.',
          ).then(
            () => setDirty(false),
            () => undefined,
          )
        }
      />
      <AdminNotice
        loading={loading}
        error={assetError || error}
        failed={failed}
        message={assetMessage || message}
        onRetry={() => void reload()}
      />
      <div className="v5-admin-layout">
        <main>
          <section className="v4-panel v5-admin-form">
            <header>
              <h2>Bagian atas beranda</h2>
              <Link href="/" target="_blank">
                Lihat beranda
              </Link>
            </header>
            <label>
              Judul besar
              <input
                value={form.subtitle}
                onChange={(event) => field('subtitle', event.target.value)}
              />
            </label>
            <label>
              Penjelasan di bawah judul
              <textarea
                value={form.paragraph}
                onChange={(event) => field('paragraph', event.target.value)}
              />
            </label>
            <label>
              Foto
              <div className="v5-asset-field">
                <img src={form.image} alt="Foto beranda saat ini" />
                <span>
                  <label className="v9-file-button">
                    <Upload /> Ganti foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) =>
                        void uploadAsset('image', event.target.files?.[0])
                      }
                    />
                  </label>
                  <small>
                    JPG, PNG, atau WebP. Paling pas 2400×1000 piksel.
                  </small>
                </span>
              </div>
            </label>
          </section>
          <section className="v4-panel v5-admin-form">
            <header>
              <h2>Tombol beranda</h2>
            </header>
            <div className="v5-form-grid">
              <label>
                Tulisan tombol utama
                <input
                  value={form.cta2}
                  onChange={(event) => field('cta2', event.target.value)}
                />
              </label>
              <label>
                Membuka halaman
                <PagePicker
                  value={form.cta2Href}
                  onChange={(value) => field('cta2Href', value)}
                />
              </label>
              <label>
                Tulisan tombol kedua
                <input
                  value={form.cta1}
                  onChange={(event) => field('cta1', event.target.value)}
                />
              </label>
              <label>
                Membuka halaman
                <PagePicker
                  value={form.cta1Href}
                  onChange={(value) => field('cta1Href', value)}
                />
              </label>
            </div>
          </section>
        </main>
        <aside>
          <section className="v4-panel v5-admin-form">
            <header>
              <h2>Logo dan ikon</h2>
            </header>
            <label>
              Logo di menu atas
              <div className="v5-logo-editor">
                <img src={form.logo} alt="Logo saat ini" />
                <label className="v9-file-button">
                  <Upload /> Ganti logo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) =>
                      void uploadAsset('logo', event.target.files?.[0])
                    }
                  />
                </label>
              </div>
            </label>
            <label>
              Ikon kecil di tab browser
              <label className="v9-file-button">
                <Image /> Ganti ikon
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    void uploadAsset('favicon', event.target.files?.[0])
                  }
                />
              </label>
            </label>
            <label>
              Gambar saat tautan dibagikan di media sosial
              <label className="v9-file-button">
                <Image /> Ganti gambar
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    void uploadAsset('socialPreview', event.target.files?.[0])
                  }
                />
              </label>
            </label>
          </section>
        </aside>
      </div>
    </div>
  );
}

export function NotificationsAdmin() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const unread = data.notifications.filter((item) => !item.read_at);
  return (
    <div className="v4-admin-content">
      <Title
        title="Notifikasi"
        copy="Kabar terbaru untuk akun Anda."
        action="Tandai semua dibaca"
        onAction={() =>
          void runAction(
            'notification.mark_all_read',
            {},
            'Semua notifikasi ditandai dibaca.',
          )
        }
        actionDisabled={!unread.length}
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <DevicePush />
      <section className="v4-panel">
        <header>
          <h2>Semua notifikasi</h2>
        </header>
        <div className="v5-admin-list r-rows">
          {data.notifications.map((x) => (
            <article key={x.id}>
              <Bell />
              <span>
                <b>{x.title}</b>
                <small>
                  {x.message_safe} ·{' '}
                  {new Intl.DateTimeFormat('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(x.created_at))}
                  {['high', 'urgent', 'critical'].includes(x.priority) &&
                    ' · Penting'}
                </small>
              </span>
              {x.target_path?.startsWith('/admin') && (
                <Link
                  href={x.target_path}
                  onClick={() => {
                    if (!x.read_at)
                      void runAction('notification.mark_read', { id: x.id });
                  }}
                >
                  Buka
                </Link>
              )}
              {x.read_at ? (
                <small>Dibaca</small>
              ) : (
                <button
                  onClick={() =>
                    void runAction(
                      'notification.mark_read',
                      { id: x.id },
                      'Notifikasi ditandai dibaca.',
                    )
                  }
                >
                  Tandai dibaca
                </button>
              )}
            </article>
          ))}
          {!data.notifications.length && (
            <p className="v5-filter-empty">Belum ada notifikasi.</p>
          )}
        </div>
      </section>
    </div>
  );
}

export function OrganizationAdmin() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const storedMembers = data.settings['site.organization_structure'] as
    | OrganizationMember[]
    | undefined;
  const storedAbout = data.settings['site.about'] as
    | { description?: string }
    | undefined;
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [about, setAbout] = useState('');
  const [dirty, setDirty] = useState(false);
  const [aboutDirty, setAboutDirty] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [busy, setBusy] = useState(false);
  useLeaveWarning(dirty || aboutDirty);
  const incomplete = members.filter(
    (member) => !member.role.trim() || !member.name.trim(),
  ).length;
  useEffect(() => {
    // A refresh must not overwrite edits that are still being typed.
    if (storedMembers && !dirty) setMembers(storedMembers);
  }, [JSON.stringify(storedMembers)]);
  useEffect(() => {
    if (storedAbout?.description && !aboutDirty)
      setAbout(storedAbout.description);
  }, [storedAbout?.description]);
  const updateMember = (
    id: number,
    field: keyof OrganizationMember,
    value: string,
  ) => {
    setMembers((current) =>
      current.map((member) =>
        member.id === id ? { ...member, [field]: value } : member,
      ),
    );
    setDirty(true);
  };
  const addMember = () => {
    setMembers((current) => [
      ...current,
      {
        id: Date.now(),
        role: '',
        name: '',
        unit: '',
        image: '/dpm-crest.png',
      },
    ]);
    setDirty(true);
  };
  const pickPhoto = async (id: number, picked: File) => {
    setPhotoError('');
    if (picked.size > 20 * 1024 * 1024)
      return setPhotoError('Ukuran foto maksimal 20 MB. Pilih foto lain.');
    const file = await shrinkPhoto(picked, 1000, 150 * 1024);
    const reader = new FileReader();
    reader.onload = () => updateMember(id, 'image', String(reader.result));
    reader.onerror = () =>
      setPhotoError('Foto tidak bisa dibaca. Pilih foto lain.');
    reader.readAsDataURL(file);
  };
  // Photos are stored as files; the list only keeps their addresses. Embedding
  // them made the list too large to send after a few members.
  const saveMembers = async () => {
    setBusy(true);
    setPhotoError('');
    const saved = [...members];
    try {
      for (const [index, member] of saved.entries()) {
        if (!member.image?.startsWith('data:')) continue;
        const embedded = fileFromDataUrl(member.image, 'foto-pengurus');
        if (!embedded)
          throw new Error(`Foto ${member.name} rusak. Pilih foto lain.`);
        const [photo] = await uploadFiles(
          [await shrinkPhoto(embedded, 1000, 150 * 1024)],
          'public-media',
          1,
          20 * 1024 * 1024,
          { alt: `Foto ${member.name}` },
        );
        saved[index] = { ...member, image: photo.publicUrl };
      }
    } catch (problem) {
      // Photos that did arrive are kept, so a retry only sends the rest.
      setMembers(saved);
      setPhotoError(
        problem instanceof Error && problem.message
          ? problem.message
          : 'Foto belum terunggah. Periksa koneksi, lalu coba lagi.',
      );
      setBusy(false);
      return;
    }
    setMembers(saved);
    await runAction(
      'setting.save',
      {
        namespace: 'site',
        key: 'organization_structure',
        value: saved,
        isPublic: true,
      },
      'Daftar pengurus sudah diperbarui.',
    ).then(
      () => setDirty(false),
      () => undefined,
    );
    setBusy(false);
  };
  // An ORMAWA account only has its own page here.
  if (data.me && !can(data, 'settings') && !can(data, 'superAdmin'))
    return (
      <div className="v4-admin-content">
        <Title
          title="Halaman ORMAWA"
          copy="Isi yang Anda simpan langsung tampil di halaman ORMAWA pada situs."
          action=""
        />
        <AdminNotice
          loading={loading}
          error={error}
          failed={failed}
          message={message}
          onRetry={() => void reload()}
        />
        <OrganizationEditor data={data} runAction={runAction} />
      </div>
    );
  return (
    <div className="v4-admin-content">
      <Title
        title="Pengurus & ORMAWA"
        copy="Kelola isi halaman Tentang, daftar pengurus, periode, dan halaman ORMAWA."
        action=""
      />
      <AdminNotice
        loading={loading}
        error={photoError || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <div className="v5-admin-layout">
        <main>
          <section className="v4-panel v5-admin-form">
            <header>
              <h2>Halaman Tentang</h2>
              <Link href="/tentang" target="_blank">
                Lihat di situs
              </Link>
            </header>
            <label>
              Deskripsi DPM
              <textarea
                value={about}
                onChange={(event) => {
                  setAbout(event.target.value);
                  setAboutDirty(true);
                }}
              />
            </label>
            <button
              type="button"
              className="primary"
              disabled={!aboutDirty}
              onClick={() =>
                void runAction(
                  'setting.save',
                  {
                    namespace: 'site',
                    key: 'about',
                    value: { description: about },
                    isPublic: true,
                  },
                  'Deskripsi DPM sudah diperbarui.',
                ).then(
                  () => setAboutDirty(false),
                  () => undefined,
                )
              }
            >
              <Save /> Simpan deskripsi
            </button>
          </section>
          {can(data, 'superAdmin') && (
            <section className="v4-panel v5-admin-form">
              <PeriodEditor data={data} runAction={runAction} />
            </section>
          )}
          <section className="v4-panel">
            <header>
              <div>
                <h2>Daftar pengurus</h2>
                <p>
                  Ketua, Wakil Ketua, dan Sekretaris tampil paling atas. Anggota
                  lain dikelompokkan menurut unit, misalnya Komisi A.
                </p>
              </div>
              <button className="primary" type="button" onClick={addMember}>
                <Plus /> Tambah pengurus
              </button>
            </header>
            <datalist id="member-roles">
              {[
                'Ketua',
                'Wakil Ketua 1',
                'Wakil Ketua 2',
                'Sekretaris',
                'Ketua Komisi',
                'Anggota',
              ].map((role) => (
                <option key={role} value={role} />
              ))}
            </datalist>
            <datalist id="member-units">
              {[
                ...new Set([
                  'Pimpinan',
                  'Komisi A',
                  'Komisi B',
                  ...members.map((member) => member.unit).filter(Boolean),
                ]),
              ].map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>
            <div className="v6-structure-editor">
              {members.map((member) => (
                <article key={member.id}>
                  <div className="v6-member-photo">
                    <img
                      src={member.image}
                      alt={member.name ? `Foto ${member.name}` : ''}
                    />
                    <label>
                      <Upload /> Ganti foto
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void pickPhoto(member.id, file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="v6-member-fields">
                    <label>
                      Jabatan
                      <input
                        list="member-roles"
                        placeholder="Contoh: Wakil Ketua 1"
                        value={member.role}
                        onChange={(event) =>
                          updateMember(member.id, 'role', event.target.value)
                        }
                      />
                    </label>
                    <label>
                      Nama pengurus
                      <input
                        placeholder="Nama lengkap"
                        value={member.name}
                        onChange={(event) =>
                          updateMember(member.id, 'name', event.target.value)
                        }
                      />
                    </label>
                    <label>
                      Unit atau komisi
                      <input
                        list="member-units"
                        placeholder="Contoh: Komisi A"
                        value={member.unit}
                        onChange={(event) =>
                          updateMember(member.id, 'unit', event.target.value)
                        }
                      />
                    </label>
                  </div>
                  <button
                    className="v6-remove"
                    type="button"
                    onClick={() => {
                      if (
                        member.name &&
                        !window.confirm(
                          `Hapus ${member.name} dari daftar? Berlaku setelah Anda menyimpan.`,
                        )
                      )
                        return;
                      setMembers((current) =>
                        current.filter((item) => item.id !== member.id),
                      );
                      setDirty(true);
                    }}
                  >
                    Hapus
                  </button>
                </article>
              ))}
            </div>
            {!members.length && (
              <p className="v5-filter-empty">Belum ada pengurus.</p>
            )}
            <footer className="v6-editor-footer v9-structure-actions r-sticky-save">
              <p>
                {incomplete
                  ? `${incomplete} pengurus belum punya nama atau jabatan`
                  : dirty
                    ? 'Ada perubahan yang belum disimpan'
                    : `${members.length} pengurus tampil di halaman Tentang`}
              </p>
              <button
                className="primary"
                type="button"
                disabled={!dirty || incomplete > 0 || busy}
                onClick={() => void saveMembers()}
              >
                <Save /> {busy ? 'Menyimpan…' : 'Simpan daftar pengurus'}
              </button>
            </footer>
          </section>
        </main>
        {can(data, 'superAdmin') && (
          <aside>
            <OrganizationEditor data={data} runAction={runAction} />
          </aside>
        )}
      </div>
    </div>
  );
}

export function PermissionAdmin() {
  const { data, loading, error, failed, message, runAction, reload } =
    useAdminPortal();
  const [query, setQuery] = useState('');
  const roleKeys = [
    'super_admin',
    'chairperson',
    'secretary',
    'organization_unit',
    'ormawa',
  ];
  const roleNames = roleKeys.map((key) =>
    roleLabel(key, data.roles.find((role) => role.key === key)?.name),
  );
  return (
    <div className="v4-admin-content">
      <Title
        title="Izin Akses"
        copy="Centang tindakan yang boleh dilakukan setiap peran."
        action=""
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <section className="v4-panel v5-permission">
        <header>
          <div>
            <h2>Daftar izin</h2>
            <p>Perubahan langsung berlaku untuk semua akun dengan peran itu.</p>
          </div>
        </header>
        <div className="v9-toolbar">
          <label>
            <Search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Cari izin"
              placeholder="Cari izin"
            />
          </label>
        </div>
        <div className="r-permissions">
          <b>Tindakan</b>
          {roleNames.map((x) => (
            <b key={x}>{x}</b>
          ))}
          {data.permissions
            .filter((item) =>
              `${permissionCopy(item.key, item.description)} ${item.key}`
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
            )
            .flatMap((permission) => [
              <span key={permission.key}>
                {permissionCopy(permission.key, permission.description)}
                <small>{permission.key}</small>
              </span>,
              ...roleKeys.map((roleKey, index) => (
                <label key={permission.key + roleKey}>
                  <input
                    type="checkbox"
                    aria-label={`${permissionCopy(permission.key, permission.description)} untuk ${roleNames[index]}`}
                    checked={Boolean(permission.roles?.[roleKey])}
                    onChange={(event) => {
                      const allowed = event.target.checked;
                      if (
                        !window.confirm(
                          `${allowed ? 'Beri' : 'Cabut'} izin “${permissionCopy(permission.key, permission.description)}” ${allowed ? 'kepada' : 'dari'} semua akun ${roleNames[index]}?`,
                        )
                      )
                        return;
                      void runAction(
                        'permission.set',
                        {
                          permissionKey: permission.key,
                          roleKey,
                          allowed,
                        },
                        'Izin diperbarui.',
                      );
                    }}
                  />
                  <small>{roleNames[index]}</small>
                </label>
              )),
            ])}
        </div>
      </section>
    </div>
  );
}

export function AuditAdmin() {
  const { data, loading, error, failed, reload } = useAdminPortal();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('');
  const records = data.audit.filter((item) =>
    `${item.actor_name ?? item.actor_type} ${item.action} ${activityLabel(item.action)} ${item.target_type} ${item.result}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const exportAudit = () => {
    const rows = [
      ['Waktu', 'Aktor', 'Aksi', 'Target', 'Hasil', 'Alasan'],
      ...records.map((x) => [
        x.occurred_at,
        x.actor_name ?? x.actor_type,
        x.action,
        x.target_type,
        x.result,
        x.reason ?? '',
      ]),
    ];
    downloadCsv(`audit-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };
  return (
    <div className="v4-admin-content">
      <Title
        title="Riwayat Aktivitas"
        copy="Siapa mengubah apa dan kapan di portal ini."
        action="Unduh riwayat"
        actionDisabled={!records.length}
        onAction={exportAudit}
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}

        onRetry={() => void reload()}
      />
      <div className="v4-admin-stats">
        <Metric
          icon={History}
          label="24 jam terakhir"
          value={String(
            data.audit.filter(
              (x) => Date.now() - new Date(x.occurred_at).getTime() <= 86400000,
            ).length,
          )}
          note="Aktivitas tercatat"
        />
        <Metric
          icon={Activity}
          label="Sesuai pencarian"
          value={String(records.length)}
          note={`Dari ${data.audit.length} aktivitas dimuat`}
        />
        <Metric
          icon={LockKeyhole}
          label="Ditolak"
          value={String(
            data.audit.filter((x) => x.result.toLowerCase().includes('den'))
              .length,
          )}
          note="Tidak punya izin"
        />
      </div>
      <section className="v4-panel">
        <header>
          <div>
            <h2>Daftar aktivitas</h2>
          </div>
          <label className="v5-audit-search">
            <Search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Cari aktivitas"
              placeholder="Cari nama atau tindakan"
            />
          </label>
        </header>
        <div className="v5-audit-list">
          {records.map((x) => (
            <article key={x.id}>
              <span
                className={
                  x.result.toLowerCase().includes('den') ? 'deny' : 'ok'
                }
              >
                {x.result.toLowerCase().includes('den')
                  ? 'Ditolak'
                  : ['success', 'succeeded', 'ok', 'allowed'].includes(
                        x.result.toLowerCase(),
                      )
                    ? 'Berhasil'
                    : x.result}
              </span>
              <div>
                <b>{activityLabel(x.action)}</b>
                <small>{x.actor_name ?? x.actor_type}</small>
              </div>
              <time>
                {new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(x.occurred_at))}
              </time>
              {x.reason && (
                <button
                  type="button"
                  aria-expanded={open === x.id}
                  onClick={() => setOpen(open === x.id ? '' : x.id)}
                >
                  {open === x.id ? 'Tutup' : 'Alasan'}
                </button>
              )}
              {open === x.id && <p>{x.reason}</p>}
            </article>
          ))}
          {!records.length && (
            <p className="v5-filter-empty">Tidak ada aktivitas yang cocok.</p>
          )}
        </div>
      </section>
    </div>
  );
}
