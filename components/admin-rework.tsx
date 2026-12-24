'use client';

import Link from 'next/link';
import { RegistrationsAdmin } from './registrations-admin';
import {
  OrmawaUnitsAdmin,
  OrmawaUnitAssignment,
  UnitMembers,
} from './ormawa-units-admin';
import { EditableMedia } from './editable-media';
import { contentMedia, type ContentMedia } from '@/lib/content-media';
import { can, needsAnswer, type AdminPortalSnapshot } from '@/lib/admin-portal';
import { ddasCategories, nextDdasStates } from '@/lib/domain/rules.mjs';
import { MediaActions } from './media-actions';
import {
  DdasAttachments,
  DdasFiles,
  useDdasEvidence,
} from './ddas-attachments';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  File,
  FileText,
  Image as ImageIcon,
  LockKeyhole,
  Pin,
  PinOff,
  Plus,
  Save,
  Search,
  Upload,
  Users,
  Vote,
} from 'lucide-react';
import {
  caseHandler,
  contentStatus,
  ddasStatus,
  priorityLabel,
  ratingLabel,
  recordStatus,
  roleLabel,
  waitingLabel,
} from '@/lib/labels';
import { AdminNotice, Missing } from './admin-notice';
import { useAdminPortal } from './use-admin-portal';
import { pinnedFirst } from '@/lib/public-portal';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { useLeaveWarning } from './use-leave-warning';

type Uploaded = {
  assetId: string;
  bucket: string;
  objectPath: string;
  publicUrl: string;
  name: string;
  mimeType: string;
  size: number;
};
type Program = {
  slug: string;
  title: string;
  copy: string;
  unit: string;
  media: 'photo' | 'video' | 'gallery';
  image: string;
  progress: number;
  success: number;
  updateNote: string;
  updatedAt: string;
  documentation: ContentMedia[];
  continuityIndicator: string;
  successIndicator: string;
};

function Title({
  title,
  copy,
  children,
}: {
  title: string;
  copy: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="v4-admin-title">
      <div>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {children && <div>{children}</div>}
    </header>
  );
}
function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
export async function uploadFiles(
  files: File[],
  bucket: 'public-media' | 'private-media',
  limit: number,
  maxEach: number,
  extra: Record<string, string> = {},
) {
  if (files.length > limit) throw new Error(`Maksimal ${limit} file.`);
  const uploaded: Uploaded[] = [];
  for (const file of files) {
    if (file.size > maxEach)
      throw new Error(
        `${file.name} melebihi batas ${Math.round(maxEach / 1024 / 1024)} MB.`,
      );
    const info = {
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      bucket,
      ...extra,
    };
    const prepared = await fetch('/api/admin/media/direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    });
    const signed = (await prepared.json()) as {
      ok: boolean;
      url: string;
      path: string;
      message?: string;
    };
    if (!prepared.ok || !signed.ok)
      throw Error(signed.message ?? 'Upload belum disiapkan.');
    const sent = await fetch(signed.url, {
      method: 'PUT',
      headers: { 'Content-Type': info.type, 'Cache-Control': 'max-age=3600' },
      body: file,
    });
    if (!sent.ok) throw Error('File gagal diunggah. Coba kembali.');
    const sha = Array.from(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', await file.arrayBuffer()),
      ),
      (v) => v.toString(16).padStart(2, '0'),
    ).join('');
    const response = await fetch('/api/admin/media/direct', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...info, path: signed.path, sha }),
    });
    const payload = (await response.json()) as {
      ok: boolean;
      data?: Uploaded;
      message?: string;
    };
    if (!response.ok || !payload.ok || !payload.data)
      throw new Error(payload.message || 'Upload gagal.');
    uploaded.push(payload.data);
  }
  return uploaded;
}

/** Public address of a library file. Private files have none. */
function assetUrl(item: { bucket: string; object_path: string }) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  return base && item.bucket === 'public-media'
    ? `${base}/storage/v1/object/public/${item.bucket}/${item.object_path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : '';
}

export function MediaAdminRework() {
  const { data, loading, error, failed, reload } = useAdminPortal();
  const [problem, setProblem] = useState('');
  const [copied, setCopied] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('Semua');
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [caption, setCaption] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = data.media.filter(
    (x) =>
      (kind === 'Semua' ||
        (kind === 'Gambar'
          ? x.mime_type.startsWith('image/')
          : kind === 'Dokumen'
            ? x.mime_type.includes('pdf') || x.mime_type.includes('document')
            : !x.mime_type.startsWith('image/'))) &&
      `${x.original_filename} ${x.alt_default ?? ''}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  async function submit() {
    if (!file) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      await uploadFiles([file], 'public-media', 1, 20 * 1024 * 1024, {
        alt,
        caption,
      });
      setFile(null);
      setAlt('');
      setCaption('');
      setMessage('File tersimpan di pustaka.');
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'File belum terunggah.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v4-admin-content">
      <Title
        title="Media"
        copy="Simpan gambar, video, dan dokumen, lalu salin tautannya."
      />
      <AdminNotice
        loading={loading}
        error={problem || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <div className="v5-admin-layout v9-media-layout">
        <section className="v4-panel v5-admin-form">
          <header>
            <div>
              <h2>Unggah file</h2>
              <p>Maksimal 20 MB per file.</p>
            </div>
          </header>
          <label className="v9-drop">
            <Upload />
            <b>{file?.name || 'Pilih file dari perangkat'}</b>
            <small>Gambar, video, audio, PDF, atau dokumen</small>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <label>
            Deskripsi gambar (opsional)
            <input
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Contoh: rapat pleno DPM di aula FIPP"
            />
          </label>
          <label>
            Keterangan (opsional)
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Keterangan yang tampil bersama file"
            />
          </label>
          <button
            className="primary"
            disabled={!file || busy}
            onClick={() => void submit()}
          >
            <Upload />
            {busy ? 'Mengunggah…' : 'Unggah file'}
          </button>
        </section>
        <section className="v4-panel">
          <header>
            <div>
              <h2>Pustaka media</h2>
              <p>{rows.length} file</p>
            </div>
          </header>
          <div className="v9-toolbar">
            <label>
              <Search />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama atau deskripsi"
              />
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              aria-label="Saring jenis file"
            >
              <option>Semua</option>
              <option>Gambar</option>
              <option>Dokumen</option>
              <option>Media lain</option>
            </select>
          </div>
          <div className="v9-media-grid">
            {rows.map((x) => (
              <article key={x.id}>
                {x.mime_type.startsWith('image/') && assetUrl(x) ? (
                  <img src={assetUrl(x)} alt="" loading="lazy" />
                ) : x.mime_type.startsWith('image/') ? (
                  <ImageIcon />
                ) : (
                  <File />
                )}
                <span>
                  <b>{x.original_filename}</b>
                  <small>
                    {x.mime_type} · {(x.byte_size / 1024 / 1024).toFixed(2)} MB
                  </small>
                  <small>{x.alt_default || 'Belum ada deskripsi'}</small>
                  {assetUrl(x) && (
                    <button
                      type="button"
                      className="r-copy"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(assetUrl(x))
                          .then(() => setCopied(x.id))
                          .catch(() =>
                            setProblem(
                              'Tautan belum tersalin. Izinkan akses papan klip di browser.',
                            ),
                          )
                      }
                    >
                      {copied === x.id ? 'Tersalin' : 'Salin tautan'}
                    </button>
                  )}
                </span>
              </article>
            ))}
            {!rows.length && (
              <p className="v5-filter-empty">Belum ada aset yang sesuai.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ProgramsAdminRework() {
  const [editFiles, setEditFiles] = useState<Record<string, File[]>>({});
  const [items, setItems] = useState<Program[]>([]);
  const [selected, setSelected] = useState('');
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [draft, setDraft] = useState({
    title: '',
    copy: '',
    unit: '',
    progress: 0,
    success: 0,
    continuityIndicator: '',
    successIndicator: '',
    updateNote: '',
  });
  const creatingText = Boolean(draft.title || draft.copy || draft.updateNote);
  useLeaveWarning(dirty.length > 0 || (creating && creatingText));
  /** Reloads the list but keeps programs that still have unsaved edits. */
  async function load(keep: string[] = dirty) {
    try {
      const r = await fetch('/api/programs', { cache: 'no-store' });
      const p = (await r.json()) as { ok: boolean; data?: Program[] };
      if (!r.ok || !p.ok) throw new Error('programs_unavailable');
      setFailed(false);
      setItems((all) =>
        (p.data ?? []).map((item) =>
          keep.includes(item.slug)
            ? (all.find((x) => x.slug === item.slug) ?? item)
            : item,
        ),
      );
      setSelected((s) =>
        (p.data ?? []).some((x) => x.slug === s)
          ? s
          : (p.data?.[0]?.slug ?? ''),
      );
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const current = items.find((x) => x.slug === selected);
  function update(
    field: keyof Program,
    value: string | number | ContentMedia[],
  ) {
    setItems((all) =>
      all.map((x) => (x.slug === selected ? { ...x, [field]: value } : x)),
    );
    setDirty((all) => (all.includes(selected) ? all : [...all, selected]));
  }
  async function save() {
    if (!current) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const uploaded = await uploadFiles(
        editFiles[current.slug] ?? [],
        'public-media',
        5 - current.documentation.length,
        20 * 1024 * 1024,
      );
      const documentation = [
        ...current.documentation,
        ...uploaded.map((m) => ({ ...m, url: m.publicUrl })),
      ];
      update('documentation', documentation);
      setEditFiles((all) => ({ ...all, [current.slug]: [] }));
      const r = await fetch('/api/programs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...current, documentation }),
      });
      const p = (await r.json()) as { ok: boolean; message?: string };
      if (!r.ok || !p.ok) throw new Error(p.message);
      const rest = dirty.filter((slug) => slug !== current.slug);
      setDirty(rest);
      setMessage('Program tersimpan dan sudah tampil di situs.');
      await load(rest);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Program belum tersimpan.');
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const documentation = await uploadFiles(
        files,
        'public-media',
        5,
        20 * 1024 * 1024,
      );
      const r = await fetch('/api/programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          documentation: documentation.map((x) => ({
            url: x.publicUrl,
            name: x.name,
            assetId: x.assetId,
            mimeType: x.mimeType,
          })),
        }),
      });
      const p = (await r.json()) as { ok: boolean; message?: string };
      if (!r.ok || !p.ok) throw new Error(p.message);
      setCreating(false);
      setFiles([]);
      setDraft({
        title: '',
        copy: '',
        unit: '',
        progress: 0,
        success: 0,
        continuityIndicator: '',
        successIndicator: '',
        updateNote: '',
      });
      setMessage('Program baru sudah terbit di situs.');
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Program belum tersimpan.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v4-admin-content">
      <Title
        title="Program Kerja"
        copy="Pilih program di daftar untuk memperbarui progres, catatan, dan dokumentasinya."
      >
        <button className="primary" onClick={() => setCreating((v) => !v)}>
          <Plus />
          {creating ? 'Tutup formulir' : 'Tambah program'}
        </button>
      </Title>
      <AdminNotice
        loading={loading}
        failed={failed}
        error={problem}
        message={message}
        onRetry={() => void load()}
      />
      {creating && (
        <section className="v4-panel v5-admin-form v9-create-program">
          <header>
            <div>
              <h2>Program baru</h2>
              <p>
                Semua kolom wajib diisi kecuali dokumentasi. Program langsung
                tampil di situs setelah disimpan.
              </p>
            </div>
          </header>
          <div className="v5-form-grid">
            <label>
              Nama program
              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Unit penanggung jawab
              <input
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
              />
            </label>
          </div>
          <label>
            Ringkasan program
            <textarea
              placeholder="Apa kegiatannya dan untuk siapa?"
              value={draft.copy}
              onChange={(e) => setDraft({ ...draft, copy: e.target.value })}
            />
          </label>
          <div className="v5-form-grid">
            <label>
              Tanda program berjalan
              <textarea
                placeholder="Contoh: rapat rutin terlaksana setiap bulan"
                value={draft.continuityIndicator}
                onChange={(e) =>
                  setDraft({ ...draft, continuityIndicator: e.target.value })
                }
              />
            </label>
            <label>
              Tanda program berhasil
              <textarea
                placeholder="Contoh: 100 mahasiswa mengikuti kegiatan"
                value={draft.successIndicator}
                onChange={(e) =>
                  setDraft({ ...draft, successIndicator: e.target.value })
                }
              />
            </label>
          </div>
          <label>
            Kabar terbaru
            <textarea
              placeholder="Contoh: panitia sudah terbentuk"
              value={draft.updateNote}
              onChange={(e) =>
                setDraft({ ...draft, updateNote: e.target.value })
              }
            />
          </label>
          <label className="v9-drop">
            <Upload />
            <b>Tambahkan dokumentasi</b>
            <small>
              {files.length
                ? files.map((file) => file.name).join(', ')
                : 'Maksimal 5 gambar atau video, masing-masing 20 MB'}
            </small>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(e) =>
                setFiles(Array.from(e.target.files ?? []).slice(0, 5))
              }
            />
          </label>
          <Missing
            items={[
              draft.title.trim().length < 3 && 'nama program',
              draft.unit.trim().length < 2 && 'unit penanggung jawab',
              draft.copy.trim().length < 10 && 'ringkasan (minimal 10 huruf)',
              draft.continuityIndicator.trim().length < 3 &&
                'tanda program berjalan',
              draft.successIndicator.trim().length < 3 &&
                'tanda program berhasil',
              draft.updateNote.trim().length < 3 && 'kabar terbaru',
            ]}
          />
          <button
            className="primary"
            disabled={
              busy ||
              draft.title.trim().length < 3 ||
              draft.unit.trim().length < 2 ||
              draft.copy.trim().length < 10 ||
              draft.continuityIndicator.trim().length < 3 ||
              draft.successIndicator.trim().length < 3 ||
              draft.updateNote.trim().length < 3
            }
            onClick={() => void create()}
          >
            <Save />
            {busy ? 'Menyimpan…' : 'Simpan dan terbitkan'}
          </button>
        </section>
      )}
      <div className="v7-program-layout">
        <aside className="v4-panel v7-program-list">
          <header>
            <div>
              <h2>Daftar program</h2>
              <p>{items.length} program</p>
            </div>
          </header>
          {items.map((x) => (
            <button
              key={x.slug}
              className={x.slug === selected ? 'active' : ''}
              onClick={() => setSelected(x.slug)}
            >
              <span style={{ backgroundImage: `url(${x.image})` }} />
              <div>
                <b>{x.title}</b>
                <small>
                  {x.unit} · Progres {x.progress}%
                  {dirty.includes(x.slug) && ' · Belum disimpan'}
                </small>
              </div>
            </button>
          ))}
        </aside>
        {current ? (
          <main className="v4-panel v5-admin-form v7-program-editor">
            <header>
              <div>
                <h2>Perbarui program</h2>
                <p>{current.title}</p>
              </div>
              <Link href={`/program/${current.slug}`} target="_blank">
                Lihat di situs
              </Link>
            </header>
            <div className="v5-form-grid">
              <label>
                Nama program
                <input
                  value={current.title}
                  onChange={(e) => update('title', e.target.value)}
                />
              </label>
              <label>
                Unit penanggung jawab
                <input
                  value={current.unit}
                  onChange={(e) => update('unit', e.target.value)}
                />
              </label>
            </div>
            <label>
              Ringkasan
              <textarea
                value={current.copy}
                onChange={(e) => update('copy', e.target.value)}
              />
            </label>
            <div className="v7-progress-fields">
              <label>
                <span>
                  Progres pengerjaan <b>{current.progress}%</b>
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={current.progress}
                  onChange={(e) => update('progress', Number(e.target.value))}
                />
              </label>
              <label>
                <span>
                  Capaian target <b>{current.success}%</b>
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={current.success}
                  onChange={(e) => update('success', Number(e.target.value))}
                />
              </label>
            </div>
            <label>
              Kabar terbaru
              <textarea
                value={current.updateNote}
                onChange={(e) => update('updateNote', e.target.value)}
              />
            </label>
            <label>
              Tanda program berjalan
              <textarea
                value={current.continuityIndicator}
                onChange={(e) => update('continuityIndicator', e.target.value)}
              />
            </label>
            <label>
              Tanda program berhasil
              <textarea
                value={current.successIndicator}
                onChange={(e) => update('successIndicator', e.target.value)}
              />
            </label>
            <EditableMedia
              items={current.documentation}
              onChange={(items) => update('documentation', items)}
              files={editFiles[current.slug] ?? []}
              onFilesChange={(files) =>
                setEditFiles((all) => ({ ...all, [current.slug]: files }))
              }
              limit={5}
              disabled={busy}
            />
            <footer className="v7-editor-actions r-sticky-save">
              <p>
                {dirty.includes(current.slug)
                  ? 'Ada perubahan yang belum disimpan'
                  : 'Semua perubahan tersimpan'}
              </p>
              <button
                className="primary"
                disabled={
                  busy ||
                  (!dirty.includes(current.slug) &&
                    !editFiles[current.slug]?.length)
                }
                onClick={() => void save()}
              >
                <Save />
                {busy ? 'Menyimpan…' : 'Simpan perubahan'}
              </button>
            </footer>
          </main>
        ) : (
          <section className="v4-panel">
            <p className="v5-filter-empty">
              {loading || failed
                ? 'Daftar program belum termuat.'
                : 'Belum ada program kerja. Tekan Tambah program untuk memulai.'}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

type EditorKind = 'kajian' | 'berita' | 'survei' | null;
export function InsightAdminRework() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [editor, setEditor] = useState<EditorKind>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [options, setOptions] = useState(['', '']);
  const editorRef = useRef<HTMLElement>(null);
  const choices = [
    ...new Set(options.map((option) => option.trim()).filter(Boolean)),
  ];
  useLeaveWarning(Boolean(editor && (title || summary)));
  useEffect(() => {
    if (!editor) return;
    editorRef.current?.scrollIntoView({ block: 'start' });
    editorRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [editor]);
  function open(kind: EditorKind) {
    if (
      editor &&
      editor !== kind &&
      (title || summary) &&
      !window.confirm('Tulisan yang belum disimpan akan hilang. Lanjutkan?')
    )
      return;
    if (editor !== kind) {
      setTitle('');
      setSummary('');
      setFiles([]);
      setOptions(['', '']);
      setNotice('');
    }
    setEditor(kind);
  }
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const type = (key: string) => data.contentTypes.find((x) => x.key === key);
  const kajian = data.contents.filter((x) => x.content_type === 'd-sight');
  const berita = data.contents.filter((x) => x.content_type === 'berita');
  const surveys = data.surveys;
  const isOpen = (survey: (typeof surveys)[number]) =>
    survey.is_open ?? survey.status === 'active';
  const [toggling, setToggling] = useState('');
  async function toggleSurvey(survey: (typeof surveys)[number]) {
    const closing = isOpen(survey);
    if (
      closing &&
      !window.confirm(
        `Tutup “${survey.title}”? Mahasiswa tidak bisa mengisinya lagi, tetapi jawaban tetap tersimpan.`,
      )
    )
      return;
    setToggling(survey.id);
    await runAction(
      closing ? 'survey.close' : 'survey.reopen',
      { id: survey.id },
      closing ? 'Survei ditutup.' : 'Survei dibuka lagi di situs.',
    ).catch(() => undefined);
    setToggling('');
  }
  const [pinning, setPinning] = useState('');
  async function togglePin(item: (typeof berita)[number]) {
    setPinning(item.id);
    await runAction(
      item.featured ? 'content.unpin' : 'content.pin',
      { id: item.id },
      item.featured
        ? 'Pin dilepas. Berita terbaru kembali tampil paling besar.'
        : 'Berita dipin dan tampil paling besar di situs.',
    ).catch(() => undefined);
    setPinning('');
  }
  async function publish(
    kind: Exclude<EditorKind, null>,
    status: 'draft' | 'published' = 'published',
  ) {
    setBusy(true);
    setNotice('');
    try {
      if (kind === 'survei') {
        await runAction(
          'survey.save',
          {
            title,
            // The same question may be asked again after an earlier round.
            slug: `${slugify(title)}-${Date.now().toString(36)}`,
            options: choices,
          },
          'Survei sudah dibuka di situs.',
        );
      } else {
        const uploaded = await uploadFiles(
          await Promise.all(files.map((file) => shrinkPhoto(file))),
          'public-media',
          8,
          20 * 1024 * 1024,
        );
        const contentType = type(kind === 'kajian' ? 'd-sight' : 'berita');
        if (!contentType)
          throw new Error(
            'Jenis publikasi ini belum tersedia di database. Hubungi Super Admin.',
          );
        await runAction(
          'content.save',
          {
            id: '',
            title,
            slug: slugify(title),
            summary,
            body: {
              schemaVersion: 1,
              blocks: [{ type: 'paragraph', text: summary }],
              attachments: uploaded,
            },
            status,
            contentTypeId: contentType.id,
            unitId: '',
            language: 'id',
            visibility: 'public',
          },
          status === 'draft'
            ? 'Draf tersimpan. Buka lagi lewat tombol Edit.'
            : kind === 'kajian'
              ? 'Kajian sudah terbit di situs.'
              : 'Berita sudah terbit di situs.',
        );
      }
      setTitle('');
      setSummary('');
      setFiles([]);
      setOptions(['', '']);
      setEditor(null);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Publikasi gagal.');
    } finally {
      setBusy(false);
    }
  }
  const cards = [
    {
      kind: 'kajian' as const,
      title: 'Kajian',
      cta: 'Tulis kajian',
      icon: BarChart3,
      rows: kajian.map((x) => ({
        id: x.id,
        title: x.title,
        note: contentStatus(x.status),
        survey: undefined,
        news: undefined,
      })),
    },
    {
      kind: 'berita' as const,
      title: 'Berita',
      cta: 'Tulis berita',
      icon: FileText,
      rows: pinnedFirst(berita).map((x) => ({
        id: x.id,
        title: x.title,
        note: `${contentStatus(x.status)}${x.featured ? ' · Dipin' : ''}`,
        survey: undefined,
        news: x,
      })),
    },
    {
      kind: 'survei' as const,
      title: 'Survei',
      cta: 'Buat survei',
      icon: Vote,
      rows: surveys.map((x) => ({
        id: x.id,
        title: x.title,
        note: `${isOpen(x) ? 'Dibuka' : 'Ditutup'} · ${x.response_count} jawaban`,
        survey: x,
        news: undefined,
      })),
    },
  ];
  return (
    <div className="v4-admin-content">
      <Title
        title="D-SIGHT"
        copy="Berita, kajian, dan survei. Laporan serta surat resmi ada di D-TRACE."
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      {editor && (
        <section
          className="v4-panel v5-admin-form v9-inline-editor r-anchor"
          ref={editorRef}
        >
          <header>
            <div>
              <h2>
                {editor === 'survei'
                  ? 'Survei baru'
                  : editor === 'kajian'
                    ? 'Kajian baru'
                    : 'Berita baru'}
              </h2>
              <p>
                {editor === 'survei'
                  ? 'Survei langsung dibuka. Pertanyaannya tidak bisa diubah, tetapi survei bisa ditutup kapan saja. Maksimal 10 yang dibuka bersamaan.'
                  : 'Simpan sebagai draf kalau belum siap terbit.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (
                  (title || summary) &&
                  !window.confirm(
                    'Tulisan yang belum disimpan akan hilang. Tutup saja?',
                  )
                )
                  return;
                setTitle('');
                setSummary('');
                setFiles([]);
                setEditor(null);
              }}
            >
              Tutup
            </button>
          </header>
          <label>
            {editor === 'survei' ? 'Pertanyaan' : 'Judul'}
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {editor === 'survei' ? (
            <>
              {options.map((value, i) => (
                <div className="r-option" key={i}>
                  <label>
                    Pilihan {i + 1}
                    <input
                      value={value}
                      onChange={(e) =>
                        setOptions((all) =>
                          all.map((x, j) => (i === j ? e.target.value : x)),
                        )
                      }
                    />
                  </label>
                  {options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Hapus pilihan ${i + 1}`}
                      onClick={() =>
                        setOptions((all) => all.filter((_, j) => j !== i))
                      }
                    >
                      Hapus
                    </button>
                  )}
                </div>
              ))}
              {options.length < 10 && (
                <button
                  type="button"
                  onClick={() => setOptions((all) => [...all, ''])}
                >
                  <Plus /> Tambah pilihan
                </button>
              )}
            </>
          ) : (
            <>
              <label>
                Isi tulisan
                <textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                />
              </label>
              <label className="v9-drop">
                <Upload />
                <b>
                  {editor === 'kajian'
                    ? 'Gambar, video, dan dokumen kajian'
                    : 'Gambar dan video'}
                </b>
                <small>
                  Maksimal 8 file, 20 MB per file · {files.length} dipilih
                </small>
                <input
                  type="file"
                  multiple
                  accept={
                    editor === 'kajian'
                      ? 'image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt'
                      : 'image/*,video/*'
                  }
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
              </label>
              <ul>
                {files.map((f, i) => (
                  <li key={i}>{f.name}</li>
                ))}
              </ul>
            </>
          )}
          {notice && <p role="alert">{notice}</p>}
          <Missing
            items={[
              !title.trim() && (editor === 'survei' ? 'pertanyaan' : 'judul'),
              editor === 'survei' &&
                choices.length < 2 &&
                'dua pilihan yang berbeda',
              editor !== 'survei' && !summary.trim() && 'isi tulisan',
            ]}
          />
          <div className="r-actions">
            <button
              type="button"
              className="primary"
              disabled={
                busy ||
                !title.trim() ||
                (editor === 'survei' ? choices.length < 2 : !summary.trim())
              }
              onClick={() => void publish(editor)}
            >
              <Save />
              {busy
                ? 'Menyimpan…'
                : editor === 'survei'
                  ? 'Buka survei'
                  : 'Terbitkan'}
            </button>
            {editor !== 'survei' && (
              <button
                type="button"
                disabled={busy || !title.trim()}
                onClick={() => void publish(editor, 'draft')}
              >
                Simpan draf
              </button>
            )}
          </div>
        </section>
      )}
      <div className="v9-insight-grid">
        {cards.map(({ kind, title: label, cta, icon: Icon, rows }) => (
          <section className="v4-panel" key={kind}>
            <header>
              <div>
                <Icon />
                <h2>{label}</h2>
              </div>
              <button className="primary" onClick={() => open(kind)}>
                <Plus />
                {cta}
              </button>
            </header>
            <div className="v5-admin-list">
              {rows.map((x) => (
                <article key={x.id}>
                  <Icon />
                  <span>
                    <b>{x.title}</b>
                    <small>{x.note}</small>
                    {x.survey?.results?.length ? (
                      <details>
                        <summary>Lihat hasil</summary>
                        <ul className="r-results">
                          {x.survey.results.map((result) => (
                            <li key={result.option}>
                              <span>{result.option}</span>
                              <b>{result.count}</b>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </span>
                  {x.survey ? (
                    <button
                      type="button"
                      disabled={toggling === x.id}
                      onClick={() => void toggleSurvey(x.survey)}
                    >
                      {isOpen(x.survey) ? 'Tutup' : 'Buka lagi'}
                    </button>
                  ) : (
                    <div className="r-row-actions">
                      {x.news &&
                        can(data, 'publish') &&
                        (x.news.featured || x.news.status === 'published') && (
                          <button
                            type="button"
                            disabled={Boolean(pinning)}
                            aria-label={`${x.news.featured ? 'Lepas pin' : 'Pin'} “${x.title}”`}
                            onClick={() => void togglePin(x.news)}
                          >
                            {x.news.featured ? <PinOff /> : <Pin />}
                            {x.news.featured ? 'Lepas pin' : 'Pin'}
                          </button>
                        )}
                      <Link href={`/admin/cms?id=${x.id}`}>Edit</Link>
                    </div>
                  )}
                </article>
              ))}
              {!rows.length && (
                <p className="v5-filter-empty">
                  Belum ada {label.toLowerCase()}.
                </p>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function TraceAdminRework() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const current =
    data.periods.find((x) => x.is_current)?.name ??
    String(new Date().getFullYear());
  const match = current.match(/(\d{4})\D+(\d{4})/);
  const start = match ? Number(match[1]) : new Date().getFullYear();
  const periods = [
    `${start - 1}-${start}`,
    `${start}-${start + 1}`,
    `${start + 1}-${start + 2}`,
  ];
  const [classification, setClassification] = useState('public');
  const [period, setPeriod] = useState(periods[1]);
  const [unitId, setUnitId] = useState('');
  const [title, setTitle] = useState('');
  const [copy, setCopy] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState('');
  const documents = data.contents.filter((x) => x.content_type === 'd-trace');
  useLeaveWarning(Boolean(title || copy));
  async function submit() {
    setBusy(true);
    setLocal('');
    try {
      const uploaded = await uploadFiles(
        files,
        classification === 'public' ? 'public-media' : 'private-media',
        5,
        20 * 1024 * 1024,
        { unitId },
      );
      const contentType = data.contentTypes.find((x) => x.key === 'd-trace');
      if (!contentType)
        throw new Error(
          'Jenis publikasi ini belum tersedia di database. Hubungi Super Admin.',
        );
      await runAction(
        'content.save',
        {
          id: '',
          title,
          slug: slugify(title),
          summary: copy,
          body: {
            schemaVersion: 1,
            blocks: [{ type: 'paragraph', text: copy }],
            attachments: uploaded,
            period,
          },
          status: 'published',
          contentTypeId: contentType.id,
          unitId,
          language: 'id',
          visibility: classification,
        },
        classification === 'public'
          ? 'Dokumen sudah terbit di situs.'
          : 'Dokumen internal tersimpan.',
      );
      setTitle('');
      setCopy('');
      setFiles([]);
      setLocal('');
    } catch (e) {
      setLocal(e instanceof Error ? e.message : 'Dokumen belum tersimpan.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v4-admin-content">
      <Title
        title="D-TRACE"
        copy="Laporan dan surat resmi yang dikeluarkan khusus oleh DPM. Berita dan kajian ada di D-SIGHT."
      />
      <AdminNotice
        loading={loading}
        error={local || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <section className="v4-panel v5-admin-form v9-focused-form">
        <header>
          <div>
            <h2>Dokumen baru</h2>
          </div>
        </header>
        <div className="v5-form-grid">
          <label>
            Siapa yang bisa melihat?
            <select
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
            >
              <option value="public">Semua orang</option>
              <option value="internal">Hanya pengurus</option>
            </select>
          </label>
          <label>
            Periode
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {periods.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Unit pemilik
            <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">DPM FIPP (umum)</option>
              {data.units.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="v9-drop">
          <Upload />
          <b>Pilih file dokumen</b>
          <small>
            {files.length
              ? files.map((file) => file.name).join(', ')
              : 'Maksimal 5 file, masing-masing 20 MB'}
          </small>
          <input
            type="file"
            multiple
            onChange={(e) =>
              setFiles(Array.from(e.target.files ?? []).slice(0, 5))
            }
          />
        </label>
        <label>
          Judul
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Penjelasan singkat
          <textarea value={copy} onChange={(e) => setCopy(e.target.value)} />
        </label>
        <Missing
          items={[
            !files.length && 'file dokumen',
            !title.trim() && 'judul',
            !copy.trim() && 'penjelasan singkat',
          ]}
        />
        <button
          className="primary"
          disabled={busy || !title.trim() || !copy.trim() || !files.length}
          onClick={() => void submit()}
        >
          <Save />
          {busy
            ? 'Menyimpan…'
            : classification === 'public'
              ? 'Terbitkan dokumen'
              : 'Simpan dokumen internal'}
        </button>
      </section>
      <section className="v4-panel">
        <header>
          <div>
            <h2>Dokumen tersimpan</h2>
            <p>{documents.length} dokumen</p>
          </div>
        </header>
        <div className="v5-admin-list">
          {documents.map((item) => (
            <article key={item.id}>
              <FileText />
              <span>
                <b>{item.title}</b>
                <small>
                  {contentStatus(item.status)} ·{' '}
                  {item.visibility && item.visibility !== 'public'
                    ? 'Hanya pengurus'
                    : 'Semua orang'}{' '}
                  · {item.unit_name ?? 'DPM FIPP'}
                </small>
              </span>
              {(item.visibility ?? 'public') === 'public' && (
                <Link href={`/admin/cms?id=${item.id}`}>Edit</Link>
              )}
            </article>
          ))}
          {!documents.length && (
            <p className="v5-filter-empty">Belum ada dokumen.</p>
          )}
        </div>
      </section>
    </div>
  );
}

export function ArchiveAdminRework() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [title, setTitle] = useState('');
  const [ownerType, setOwnerType] = useState('ormawa');
  const [ownerUnitId, setOwnerUnitId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState('');
  const [status, setStatus] = useState('all');
  const archives = data.contents.filter(
    (x) =>
      x.content_type === 'd-dar' && (status === 'all' || x.status === status),
  );
  async function submit() {
    if (!file || busy) return;
    setBusy(true);
    setLocal('');
    try {
      const [uploaded] = await uploadFiles(
        [file],
        'public-media',
        1,
        20 * 1024 * 1024,
      );
      await runAction(
        'ddar.save',
        { title, ownerType, ownerUnitId, assetId: uploaded.assetId },
        'Arsip berhasil diterbitkan.',
      );
      setTitle('');
      setFile(null);
      setFileKey((value) => value + 1);
    } catch (cause) {
      setLocal(cause instanceof Error ? cause.message : 'Unggah arsip gagal.');
    } finally {
      setBusy(false);
    }
  }
  async function change(action: string, id: string) {
    if (busy) return;
    if (
      action === 'delete' &&
      !window.confirm(
        'Hapus arsip ini dari daftar? Pilih Sembunyikan bila arsip masih akan dipakai lagi.',
      )
    )
      return;
    setBusy(true);
    setLocal('');
    try {
      await runAction(
        'ddar.' + action,
        { id },
        action === 'delete'
          ? 'Arsip dihapus dari direktori.'
          : 'Status arsip diperbarui.',
      );
    } catch (cause) {
      setLocal(cause instanceof Error ? cause.message : 'Perubahan gagal.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v4-admin-content">
      <Title
        title="D-DAR"
        copy="Arsip ORMAWA seperti AD/ART, GBHK, GBHO, dan Konsideran Musyawarah. Bisa dibaca dan diunduh siapa saja."
      />
      <AdminNotice
        loading={loading}
        error={local || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <section className="v4-panel">
        <header>
          <div>
            <h2>Unggah arsip</h2>
            <p>
              Unit ORMAWA belum ada di pilihan? Super Admin bisa menambahkannya
              di menu Pengguna & Unit.
            </p>
          </div>
        </header>
        <div className="v9-archive-form">
          <label className="v9-drop">
            <Upload />
            <b>{file?.name || 'Pilih gambar, video, atau dokumen'}</b>
            <small>Maksimal 20 MB</small>
            <input
              key={fileKey}
              type="file"
              accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <label>
            Judul arsip
            <input
              value={title}
              maxLength={200}
              list="archive-kinds"
              placeholder="Contoh: AD/ART HIMA PGSD 2026"
              onChange={(event) => setTitle(event.target.value)}
            />
            <datalist id="archive-kinds">
              {['AD/ART', 'GBHK', 'GBHO', 'Konsideran Musyawarah'].map(
                (kind) => (
                  <option key={kind} value={`${kind} `} />
                ),
              )}
            </datalist>
          </label>
          <label>
            Pemilik
            <select
              value={ownerType}
              onChange={(event) => {
                setOwnerType(event.target.value);
                setOwnerUnitId('');
              }}
            >
              <option value="ormawa">ORMAWA</option>
              <option value="dpm">DPM</option>
            </select>
          </label>
          <label>
            {ownerType === 'dpm' ? 'Unit DPM' : 'Nama ORMAWA'}
            <select
              value={ownerUnitId}
              onChange={(event) => setOwnerUnitId(event.target.value)}
            >
              <option value="">
                {ownerType === 'dpm' ? 'DPM FIPP (umum)' : 'Pilih ORMAWA'}
              </option>
              {(ownerType === 'dpm' ? data.units : data.ormawaUnits)
                .filter((unit) => unit.status === 'active')
                .map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
            </select>
          </label>
          <Missing
            items={[
              !file && 'file',
              !title.trim() && 'judul arsip',
              ownerType === 'ormawa' && !ownerUnitId && 'nama ORMAWA',
            ]}
          />
          <button
            className="primary"
            disabled={
              busy ||
              !file ||
              !title.trim() ||
              (ownerType === 'ormawa' && !ownerUnitId)
            }
            onClick={() => void submit()}
          >
            <Upload />
            {busy ? 'Memproses…' : 'Terbitkan arsip'}
          </button>
        </div>
      </section>
      <section className="v4-panel">
        <header>
          <h2>Daftar arsip</h2>
          <label>
            Status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">Semua status</option>
              <option value="published">Terbit</option>
              <option value="archived">Disembunyikan</option>
            </select>
          </label>
        </header>
        <div className="ddar-admin-list">
          {archives.map((item) => (
            <article key={item.id}>
              <div>
                <h3>{item.title}</h3>
                <p>
                  {String(
                    (item.body as Record<string, unknown>)?.owner ||
                      item.unit_name ||
                      'DPM FIPP',
                  )}{' '}
                  ·{' '}
                  {item.status === 'archived'
                    ? 'Disembunyikan'
                    : contentStatus(item.status)}
                </p>
              </div>
              {contentMedia(item).map((media, index) => (
                <MediaActions key={media.url + index} media={media} />
              ))}
              <div className="ddar-admin-actions">
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() =>
                    void change(
                      item.status === 'archived' ? 'restore' : 'archive',
                      item.id,
                    )
                  }
                >
                  {item.status === 'archived'
                    ? 'Tampilkan lagi'
                    : 'Sembunyikan'}
                </button>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => void change('delete', item.id)}
                >
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
        {!archives.length && (
          <p className="v5-filter-empty">Tidak ada arsip untuk status ini.</p>
        )}
      </section>
    </div>
  );
}

type DdasCase = AdminPortalSnapshot['ddasCases'][number];
type CaseDraft = { note: string; update: string };
const emptyDraft: CaseDraft = { note: '', update: '' };
/** What the reporter reads when a status changes, until the admin edits it. */
const statusMessage: Record<string, string> = {
  triaged: 'Aspirasi Anda sedang ditinjau.',
  in_progress: 'Aspirasi Anda sedang ditindaklanjuti.',
  waiting_for_information:
    'Kami menunggu informasi tambahan sebelum bisa melanjutkan.',
  resolved: 'Penanganan aspirasi Anda sudah selesai.',
  closed: 'Aspirasi ini sudah ditutup.',
  rejected_out_of_scope: 'Aspirasi ini di luar kewenangan DPM FIPP.',
  reopened: 'Aspirasi Anda dibuka kembali.',
};
const dpmOnly = ['rejected_out_of_scope', 'closed', 'reopened'];
const closedSteps = ['resolved', 'closed', 'rejected_out_of_scope'];

export function DdasAdminRework() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [caseId, setCaseId] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('open');
  const [category, setCategory] = useState('');
  // Unsent text belongs to its own case, so it can never reach another reporter.
  const [drafts, setDrafts] = useState<Record<string, CaseDraft>>({});
  const detail = useRef<HTMLDivElement>(null);
  useLeaveWarning(
    Object.values(drafts).some((draft) => draft.note || draft.update),
  );
  const followedLink = useRef(false);
  useEffect(() => {
    if (followedLink.current || !data.ddasCases.length) return;
    followedLink.current = true;
    const params = new URLSearchParams(location.search);
    if (params.get('saring') === 'waiting') setStatus('waiting');
    const ticket = params.get('tiket');
    const linked = data.ddasCases.find((x) => x.ticket_public_id === ticket);
    if (linked) {
      setCaseId(linked.id);
      setStatus('all');
    }
  }, [data.ddasCases]);
  const rows = data.ddasCases.filter(
    (x) =>
      (status === 'all' ||
        (status === 'open'
          ? !closedSteps.includes(x.status)
          : status === 'waiting'
            ? needsAnswer(x)
            : x.status === status)) &&
      (!category || (x.category ?? 'Lainnya') === category) &&
      `${x.ticket_public_id} ${x.subject} ${caseHandler(x)}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = data.ddasCases.find((x) => x.id === caseId);
  const waiting = data.ddasCases.filter(needsAnswer).length;
  const present = [...new Set(data.ddasCases.map((x) => x.status))];
  return (
    <div className="v4-admin-content">
      <Title
        title="D-DAS"
        copy="Pilih satu aspirasi untuk membaca isinya, meneruskannya, dan mengabari pelapor."
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <section className="v4-panel r-cases">
        <header>
          <div>
            <h2>Daftar aspirasi</h2>
            <p>
              {rows.length} dari {data.ddasCases.length} aspirasi
            </p>
          </div>
          <Link href="/admin/recap">Lihat rekap</Link>
        </header>
        <div className="v9-toolbar">
          <label>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari aspirasi"
              placeholder="Cari nomor tiket, perihal, atau unit"
            />
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Saring status aspirasi"
          >
            <option value="open">Belum selesai</option>
            <option value="waiting">Perlu ditanggapi ({waiting})</option>
            <option value="all">Semua status</option>
            {present.map((key) => (
              <option key={key} value={key}>
                {ddasStatus(key)}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Saring kategori aspirasi"
          >
            <option value="">Semua kategori</option>
            {ddasCategories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="r-case-list">
          {rows.map((x) => (
            <button
              key={x.id}
              type="button"
              className={caseId === x.id ? 'active' : ''}
              aria-pressed={caseId === x.id}
              onClick={() => {
                setCaseId(x.id);
                requestAnimationFrame(() =>
                  detail.current?.scrollIntoView({ block: 'start' }),
                );
              }}
            >
              <b>{x.subject}</b>
              <span className="r-status">{ddasStatus(x.status)}</span>
              {(needsAnswer(x) || ['high', 'urgent'].includes(x.priority)) && (
                <small className="r-flag">
                  {[
                    x.waiting ? waitingLabel(x.waiting) : '',
                    x.new_reply && x.waiting !== 'reply' ? 'Balasan baru' : '',
                    ['high', 'urgent'].includes(x.priority)
                      ? `Prioritas ${priorityLabel(x.priority).toLowerCase()}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              )}
              <small>
                {[x.category, x.ticket_public_id, caseHandler(x)]
                  .filter(Boolean)
                  .join(' · ')}
                {(drafts[x.id]?.note || drafts[x.id]?.update) &&
                  ' · Ada tulisan belum dikirim'}
              </small>
            </button>
          ))}
          {!rows.length && !loading && !failed && (
            <p className="v5-filter-empty">
              {data.ddasCases.length
                ? 'Tidak ada aspirasi yang cocok. Ubah pencarian atau status.'
                : 'Belum ada aspirasi masuk.'}
            </p>
          )}
        </div>
      </section>
      <div ref={detail} className="r-anchor">
        {current ? (
          <DdasCaseDetail
            key={current.id}
            item={current}
            data={data}
            draft={drafts[current.id] ?? emptyDraft}
            onDraft={(change) =>
              setDrafts((all) => ({
                ...all,
                [current.id]: { ...(all[current.id] ?? emptyDraft), ...change },
              }))
            }
            runAction={runAction}
          />
        ) : (
          rows.length > 0 && (
            <p className="r-quiet">
              Pilih aspirasi di atas untuk membuka detailnya.
            </p>
          )
        )}
      </div>
    </div>
  );
}

const dateTime = (value: string) =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

/** DPM's own summary for the public page. It carries nothing from the case. */
function CaseOutcome({
  item,
  busy,
  onSave,
  onRemove,
}: {
  item: DdasCase;
  busy: boolean;
  onSave: (title: string, summary: string) => void;
  onRemove: () => void;
}) {
  const [title, setTitle] = useState(item.outcome?.title ?? '');
  const [summary, setSummary] = useState(item.outcome?.summary ?? '');
  return (
    <section className="v4-panel v5-admin-form">
      <h2>Tampilkan hasilnya ke publik</h2>
      <p>
        {item.outcome
          ? 'Sudah tampil di beranda dan halaman D-DAS.'
          : 'Mahasiswa lain bisa melihat bahwa aspirasi ditindaklanjuti.'}{' '}
        Tulis dengan kata-kata Anda sendiri, tanpa nama, kontak, atau cerita
        yang bisa membuka siapa pelapornya.
      </p>
      <label>
        Judul
        <input
          value={title}
          maxLength={140}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Contoh: Jam buka ruang belajar diperpanjang"
        />
      </label>
      <label>
        Apa yang berubah
        <textarea
          value={summary}
          maxLength={1000}
          onChange={(e) => setSummary(e.target.value)}
        />
      </label>
      <div className="r-actions">
        <button
          type="button"
          className="primary"
          disabled={
            busy || title.trim().length < 8 || summary.trim().length < 20
          }
          onClick={() => onSave(title.trim(), summary.trim())}
        >
          {item.outcome ? 'Simpan perubahan' : 'Tampilkan ke publik'}
        </button>
        {item.outcome && (
          <button type="button" disabled={busy} onClick={onRemove}>
            Tarik dari publik
          </button>
        )}
      </div>
    </section>
  );
}

function DdasCaseDetail({
  item,
  data,
  draft,
  onDraft,
  runAction,
}: {
  item: DdasCase;
  data: AdminPortalSnapshot;
  draft: CaseDraft;
  onDraft: (change: Partial<CaseDraft>) => void;
  runAction: ReturnType<typeof useAdminPortal>['runAction'];
}) {
  const [tab, setTab] = useState<'note' | 'attachment'>('note');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const assignedUnit = item.assigned_unit_id ?? '';
  const assignedOrmawa = item.assigned_ormawa_unit_id ?? '';
  const [unitId, setUnitId] = useState(assignedUnit);
  const [ormawaId, setOrmawaId] = useState(assignedOrmawa);
  const evidence = useDdasEvidence(item.id);
  const wholeDpm = can(data, 'ddasAll');
  // An ORMAWA account works on the case but does not forward or close it.
  const dpm = wholeDpm || (data.me?.unitIds ?? []).includes(assignedUnit);
  const finished = closedSteps.includes(item.status);
  const nextSteps = (nextDdasStates(item.status) as string[]).filter(
    (state) => dpm || !dpmOnly.includes(state),
  );
  const [next, setNext] = useState('');
  const [reason, setReason] = useState('');
  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setProblem('');
    try {
      await task();
    } catch (cause) {
      setProblem(
        cause instanceof Error ? cause.message : 'Perubahan belum tersimpan.',
      );
    } finally {
      setBusy(false);
    }
  }
  const choose = (key: string) => {
    setNext(key);
    setReason(statusMessage[key] ?? '');
  };
  return (
    <>
      <div className="v4-case-summary">
        {[
          ['Nomor tiket', item.ticket_public_id],
          ['Status', ddasStatus(item.status)],
          ['Kategori', item.category ?? 'Tidak dicatat'],
          ['Ditangani oleh', caseHandler(item)],
          [
            'Masuk',
            new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(
              new Date(item.submitted_at),
            ),
          ],
        ].map((x) => (
          <span key={x[0]}>
            <small>{x[0]}</small>
            <b>{x[1]}</b>
          </span>
        ))}
        <span>
          <small>Prioritas</small>
          {dpm && !finished ? (
            <select
              aria-label="Prioritas aspirasi"
              value={item.priority}
              disabled={busy}
              onChange={(e) =>
                void run(() =>
                  runAction(
                    'ddas.priority',
                    { id: item.id, priority: e.target.value },
                    'Prioritas diubah.',
                  ),
                )
              }
            >
              {['low', 'normal', 'high', 'urgent'].map((key) => (
                <option key={key} value={key}>
                  {priorityLabel(key)}
                </option>
              ))}
            </select>
          ) : (
            <b>{priorityLabel(item.priority)}</b>
          )}
        </span>
      </div>
      {needsAnswer(item) && (
        <p className="r-ask">
          {item.waiting === 'first' &&
            'Pelapor belum mendapat kabar sejak mengirim. Ubah status atau kirim kabar.'}
          {item.waiting === 'quiet' &&
            'Sudah seminggu tanpa kabar. Beri tahu pelapor perkembangannya.'}
          {item.waiting !== 'first' &&
            item.waiting !== 'quiet' &&
            'Pelapor membalas. Baca balasannya, lalu kirim kabar.'}
        </p>
      )}
      {problem && (
        <p className="v5-admin-message error" role="alert">
          {problem}
        </p>
      )}
      <div className="v4-case-grid v9-case-grid">
        <aside>
          <section className="v4-panel">
            <h2>{item.subject}</h2>
          </section>
          <DdasAttachments data={evidence.data} message={evidence.message} />
          {evidence.data.replies.length > 0 && (
            <section className="v4-panel r-replies">
              <h2>Balasan pelapor</h2>
              {evidence.data.replies.map((reply) => (
                <div className="r-note" key={reply.id}>
                  <p>{reply.body}</p>
                  <small>{dateTime(reply.createdAt)}</small>
                </div>
              ))}
            </section>
          )}
          <section className="v4-panel v4-timeline">
            <h2>Yang dilihat pelapor</h2>
            {item.timeline.map((x, i) => (
              <p className="done" key={i}>
                <Check />
                <span>
                  <b>{ddasStatus(x.state)}</b>
                  <small>{x.message}</small>
                </span>
              </p>
            ))}
            {!item.timeline.length && <p>Belum ada kabar untuk pelapor.</p>}
            {item.rating && (
              <p className="r-rated">
                Penilaian pelapor: <b>{ratingLabel(item.rating)}</b> terbantu
              </p>
            )}
          </section>
        </aside>
        <main>
          {dpm && !finished && (
            <section className="v4-panel v5-admin-form">
              <h2>Teruskan aspirasi</h2>
              {wholeDpm && (
                <label>
                  Unit DPM
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                  >
                    <option value="">Tidak ada</option>
                    {data.units
                      .filter((x) => x.status === 'active')
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                ORMAWA
                <select
                  value={ormawaId}
                  onChange={(e) => setOrmawaId(e.target.value)}
                >
                  <option value="">Tidak ada</option>
                  {data.ormawaUnits
                    .filter((x) => x.status === 'active')
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                Akun yang dipilih mendapat notifikasi. ORMAWA bisa membaca isi
                aspirasi, tetapi tidak melihat kontak pelapor.
              </p>
              <button
                type="button"
                className="primary"
                disabled={
                  busy ||
                  (!unitId && !ormawaId) ||
                  (unitId === assignedUnit && ormawaId === assignedOrmawa)
                }
                onClick={() =>
                  void run(() =>
                    runAction(
                      'ddas.assign',
                      { id: item.id, unitId, ormawaUnitId: ormawaId },
                      'Aspirasi diteruskan dan pelapor sudah dikabari.',
                    ),
                  )
                }
              >
                Teruskan
              </button>
            </section>
          )}
          <section className="v4-panel v5-admin-form">
            <h2>Ubah status</h2>
            <div className="v4-status-buttons">
              {nextSteps.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={next === key ? 'active' : ''}
                  aria-pressed={next === key}
                  onClick={() => choose(key)}
                >
                  {ddasStatus(key)}
                </button>
              ))}
            </div>
            {next ? (
              <>
                <label>
                  Pesan yang dibaca pelapor
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <div className="r-actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || !reason.trim()}
                    onClick={() =>
                      void run(() =>
                        runAction(
                          'ddas.status',
                          { id: item.id, status: next, message: reason.trim() },
                          `Status diubah menjadi ${ddasStatus(next)}.`,
                        ).then(() => setNext('')),
                      )
                    }
                  >
                    {busy ? 'Menyimpan…' : `Ubah ke ${ddasStatus(next)}`}
                  </button>
                  <button type="button" onClick={() => setNext('')}>
                    Batal
                  </button>
                </div>
              </>
            ) : (
              <p className="r-quiet">
                Status sekarang {ddasStatus(item.status)}.{' '}
                {nextSteps.length
                  ? 'Pilih langkah berikutnya di atas.'
                  : 'Langkah berikutnya diputuskan DPM.'}
              </p>
            )}
          </section>
          <section className="v4-panel v5-admin-form">
            <h2>Kabari pelapor</h2>
            <p>Terlihat oleh pelapor saat melacak tiketnya.</p>
            <textarea
              aria-label="Kabar untuk pelapor"
              value={draft.update}
              onChange={(e) => onDraft({ update: e.target.value })}
              placeholder="Contoh: jadwal pertemuan dengan fakultas sudah ditetapkan"
            />
            <button
              type="button"
              className="primary"
              disabled={busy || !draft.update.trim()}
              onClick={() =>
                void run(() =>
                  runAction(
                    'ddas.public_update',
                    { id: item.id, message: draft.update.trim() },
                    'Kabar terkirim ke pelapor.',
                  ).then(() => onDraft({ update: '' })),
                )
              }
            >
              Kirim kabar
            </button>
          </section>
          {wholeDpm && ['resolved', 'closed'].includes(item.status) && (
            <CaseOutcome
              item={item}
              busy={busy}
              onSave={(title, summary) =>
                void run(() =>
                  runAction(
                    'ddas.outcome_save',
                    { id: item.id, title, summary },
                    'Hasil tampil di halaman publik.',
                  ),
                )
              }
              onRemove={() =>
                void run(() =>
                  runAction(
                    'ddas.outcome_remove',
                    { id: item.id },
                    'Hasil ditarik dari halaman publik.',
                  ),
                )
              }
            />
          )}
          <section className="v4-panel v5-admin-form">
            <h2>Khusus pengurus</h2>
            <p>
              Tidak terlihat oleh pelapor.
              {dpm &&
                assignedOrmawa &&
                ' Catatan Anda juga tidak terlihat oleh ORMAWA.'}
            </p>
            <nav className="v4-case-tabs">
              {(
                [
                  ['note', 'Catatan'],
                  ['attachment', 'Lampiran'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={tab === key ? 'active' : ''}
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </nav>
            {tab === 'note' ? (
              <>
                {evidence.data.notes.map((note) => (
                  <div className="r-note" key={note.id}>
                    <p>{note.body}</p>
                    <small>
                      {[
                        note.by ?? 'Pengurus',
                        note.ormawa,
                        dateTime(note.createdAt),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                ))}
                {!evidence.message && !evidence.data.notes.length && (
                  <p className="r-quiet">Belum ada catatan.</p>
                )}
                <textarea
                  aria-label="Catatan pengurus"
                  value={draft.note}
                  onChange={(e) => onDraft({ note: e.target.value })}
                  placeholder="Tulis catatan untuk sesama pengurus"
                />
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !draft.note.trim()}
                  onClick={() =>
                    void run(() =>
                      runAction(
                        'ddas.internal_note',
                        { id: item.id, message: draft.note.trim() },
                        'Catatan tersimpan.',
                      ).then(() => {
                        onDraft({ note: '' });
                        return evidence.reload();
                      }),
                    )
                  }
                >
                  <LockKeyhole />
                  Simpan catatan
                </button>
              </>
            ) : (
              <>
                <DdasFiles files={evidence.data.staffFiles} />
                <label className="v9-drop">
                  <Upload />
                  <b>{file?.name || 'Pilih file'}</b>
                  <small>Maksimal 20 MB</small>
                  <input
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !file}
                  onClick={() =>
                    void run(async () => {
                      const [up] = await uploadFiles(
                        [file!],
                        'private-media',
                        1,
                        20 * 1024 * 1024,
                      );
                      await runAction(
                        'ddas.attach',
                        { id: item.id, assetId: up.assetId },
                        'Lampiran tersimpan.',
                      );
                      setFile(null);
                      await evidence.reload();
                    })
                  }
                >
                  <Upload />
                  {busy ? 'Mengunggah…' : 'Simpan lampiran'}
                </button>
              </>
            )}
          </section>
        </main>
      </div>
    </>
  );
}

type IamTab = 'users' | 'units' | 'ormawa-units';
export function IamAdminRework() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [tab, setTab] = useState<IamTab>('users');
  const [unit, setUnit] = useState({ name: '', code: '', description: '' });
  const [unitBusy, setUnitBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [ormawaFilter, setOrmawaFilter] = useState('');
  const users = useMemo(
    () =>
      data.users.filter(
        (x) =>
          (!ormawaFilter ||
            x.roles.some((role) => role.ormawaUnitId === ormawaFilter)) &&
          `${x.display_name} ${x.email_normalized ?? ''} ${x.roles
            .map((role) => {
              const unit = data.ormawaUnits.find(
                (item) => item.id === role.ormawaUnitId,
              );
              return `${role.name} ${unit?.name ?? ''} ${unit?.code ?? ''}`;
            })
            .join(' ')}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [data.users, data.ormawaUnits, query, ormawaFilter],
  );
  const tabs: [IamTab, string][] = [
    ['users', 'Pengguna'],
    ['units', 'Unit DPM'],
    ['ormawa-units', 'Unit ORMAWA'],
  ];
  return (
    <div className="v4-admin-content">
      <Title
        title="Pengguna & Unit"
        copy="Konfirmasi akun pengurus dan kelola unitnya."
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <nav className="v4-iam-tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? 'active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'users' && (
        <div className="v5-admin-layout">
          <section className="v4-panel">
            <header>
              <div>
                <h2>Daftar Pengguna</h2>
                <p>{users.length} pengguna sesuai pencarian.</p>
              </div>
            </header>
            <div className="v9-toolbar">
              <label>
                <Search />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama, email, atau ORMAWA"
                />
              </label>

              <select
                aria-label="Saring pengguna menurut unit ORMAWA"
                value={ormawaFilter}
                onChange={(event) => setOrmawaFilter(event.target.value)}
              >
                <option value="">Semua ORMAWA</option>
                {data.ormawaUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.code} · {unit.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="v5-admin-list">
              {users.map((x) => (
                <article key={x.id}>
                  <Users />
                  <span>
                    <b>{x.display_name}</b>
                    <small>
                      {x.email_normalized || 'Tanpa email'} ·{' '}
                      {x.roles
                        .map((r) => {
                          const unit =
                            r.key === 'ormawa'
                              ? data.ormawaUnits.find(
                                  (u) => u.id === r.ormawaUnitId,
                                )
                              : data.units.find((u) => u.id === r.unitId);
                          return `${roleLabel(r.key, r.name)}${unit ? ` · ${unit.name}` : r.key === 'ormawa' ? ' · Unit belum ditentukan' : ''}`;
                        })
                        .join(', ') || 'Belum punya peran'}
                    </small>
                    {data.me?.roles.includes('super_admin') &&
                      x.roles.some((r) => r.key === 'ormawa') && (
                        <OrmawaUnitAssignment
                          key={
                            x.id + x.roles.map((r) => r.ormawaUnitId).join(',')
                          }
                          data={data}
                          runAction={runAction}
                          user={x}
                        />
                      )}
                  </span>
                </article>
              ))}
              {!users.length && (
                <p className="v5-filter-empty">
                  Tidak ada pengguna sesuai pencarian atau unit yang dipilih.
                </p>
              )}
            </div>
          </section>
          <aside className={data.registrations?.length ? 'r-waiting' : ''}>
            <RegistrationsAdmin data={data} runAction={runAction} />
          </aside>
        </div>
      )}
      {tab === 'ormawa-units' && (
        <OrmawaUnitsAdmin data={data} runAction={runAction} />
      )}
      {tab === 'units' && (
        <div className="v5-admin-layout">
          <section className="v4-panel">
            <header>
              <div>
                <h2>Unit DPM</h2>
                <p>
                  {data.units.length} unit pada periode{' '}
                  {data.periods.find((x) => x.is_current)?.name ??
                    'yang belum diaktifkan'}
                </p>
              </div>
            </header>
            <div className="v5-admin-list">
              {data.units.map((x) => (
                <article key={x.id}>
                  <Users />
                  <span>
                    <b>{x.name}</b>
                    <small>
                      {x.code} · {recordStatus(x.status)}
                    </small>
                    <UnitMembers
                      users={data.users.filter((user) =>
                        user.roles.some((role) => role.unitId === x.id),
                      )}
                    />
                  </span>
                </article>
              ))}
              {!data.units.length && (
                <p className="v5-filter-empty">
                  Belum ada unit pada periode aktif.
                </p>
              )}
            </div>
          </section>
          <aside>
            <section className="v4-panel v5-admin-form">
              <header>
                <div>
                  <h2>Tambah unit</h2>
                  <p>Nama dan kode tidak boleh sama dengan unit lain.</p>
                </div>
              </header>
              <label>
                Nama Unit
                <input
                  value={unit.name}
                  onChange={(e) => setUnit({ ...unit, name: e.target.value })}
                />
              </label>
              <label>
                Kode
                <input
                  value={unit.code}
                  onChange={(e) =>
                    setUnit({ ...unit, code: e.target.value.toUpperCase() })
                  }
                  placeholder="Contoh: KOM-I"
                />
              </label>
              <label>
                Deskripsi
                <textarea
                  value={unit.description}
                  onChange={(e) =>
                    setUnit({ ...unit, description: e.target.value })
                  }
                />
              </label>
              <button
                className="primary"
                disabled={!unit.name.trim() || !unit.code.trim() || unitBusy}
                onClick={() => {
                  setUnitBusy(true);
                  void runAction(
                    'unit.save',
                    {
                      ...unit,
                      name: unit.name.trim(),
                      code: unit.code.trim(),
                      slug: slugify(unit.name),
                      unitType: 'commission',
                    },
                    'Unit berhasil ditambahkan.',
                  )
                    .then(() =>
                      setUnit({ name: '', code: '', description: '' }),
                    )
                    .catch(() => undefined)
                    .finally(() => setUnitBusy(false));
                }}
              >
                <Plus />
                {unitBusy ? 'Menyimpan…' : 'Tambah unit'}
              </button>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
