'use client';
import { EditableMedia } from './editable-media';
import { uploadFiles } from './admin-rework';
import type { ContentMedia } from '@/lib/content-media';
import { shrinkPhoto } from '@/lib/shrink-photo';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  MessageSquare,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { can, needsAnswer } from '@/lib/admin-portal';
import {
  caseHandler,
  contentStatus,
  contentType,
  priorityLabel,
} from '@/lib/labels';
import { AdminNotice, Missing } from './admin-notice';
import { useAdminPortal } from './use-admin-portal';
import { useLeaveWarning } from './use-leave-warning';
import { ScaleFigure } from './aspiration-scale';
import { CountUp } from './motion';

function PageTitle({
  title,
  copy,
  actions,
}: {
  title: string;
  copy: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="v4-admin-title">
      <div>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {actions && <div>{actions}</div>}
    </header>
  );
}
function Badge({ children }: { children: React.ReactNode }) {
  return <span className="v4-badge">{children}</span>;
}

export function AdminDashboardV4() {
  const { data, loading, error, failed, reload } = useAdminPortal();
  const [dashboardUnit, setDashboardUnit] = useState('Semua');
  const [dashboardPeriod, setDashboardPeriod] = useState('Semua');
  const currentPeriod = data.periods.find((item) => item.is_current);
  const statusLabel: Record<string, string> = {
    received: 'Diterima',
    triaged: 'Ditinjau',
    assigned: 'Diteruskan',
    in_progress: 'Ditindaklanjuti',
    waiting_for_information: 'Ditindaklanjuti',
    resolved: 'Selesai',
    closed: 'Selesai',
    rejected_out_of_scope: 'Selesai',
    reopened: 'Diterima',
  };
  const waiting = data.ddasCases.filter(needsAnswer).length;
  const liveCases = data.ddasCases.map((item) => [
    item.ticket_public_id,
    item.subject,
    priorityLabel(item.priority),
    statusLabel[item.status] ?? item.status,
    caseHandler(item),
    new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(item.submitted_at)),
  ]);
  const liveStats = (
    [
      [
        'ddas',
        'Total aspirasi',
        data.ddasCases.length,
        `${data.ddasCases.filter((x) => statusLabel[x.status] !== 'Selesai').length} belum selesai`,
      ],
      [
        'content',
        'Publikasi aktif',
        data.contents.filter((x) => x.status === 'published').length,
        'Sudah diterbitkan',
      ],
      [
        'comments',
        'Komentar hari ini',
        data.comments.filter(
          (x) =>
            new Date(x.created_at).toDateString() === new Date().toDateString(),
        ).length,
        `${data.comments.length} komentar seluruhnya`,
      ],
      [
        'settings',
        'Organisasi aktif',
        data.organizations.filter((x) => x.status === 'active').length,
        `${data.organizations.length} terdaftar`,
      ],
      [
        'iam',
        'Pengguna aktif',
        data.users.filter((x) => x.status === 'active').length,
        `${data.users.length} akun`,
      ],
    ] as const
  ).filter(([ability]) => can(data, ability));
  const dashboardCases = useMemo(
    () =>
      liveCases.filter(
        (item) =>
          (dashboardUnit === 'Semua' || item[4] === dashboardUnit) &&
          (dashboardPeriod === 'Semua' || item[5].startsWith(dashboardPeriod)),
      ),
    [dashboardUnit, dashboardPeriod, liveCases],
  );
  const finished = dashboardCases.filter(
    (item) => item[3] === 'Selesai',
  ).length;
  const workflowStatuses = [
    'Diterima',
    'Ditinjau',
    'Diteruskan',
    'Ditindaklanjuti',
    'Selesai',
  ];
  const dashboardDates = [
    ...new Set(liveCases.map((item) => item[5].split(',')[0])),
  ];
  return (
    <div className="v4-admin-content">
      <PageTitle
        title="Dasbor"
        copy={
          currentPeriod
            ? `Periode ${currentPeriod.name}`
            : 'Periode aktif belum diatur'
        }
      />
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}

        onRetry={() => void reload()}
      />
      <div className="v4-admin-stats r-stats">
        {liveStats.map(([, label, value, note]) => (
          <article key={label}>
            <p>{label}</p>
            <strong>
              <CountUp value={value} />
            </strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      {can(data, 'ddas') && waiting > 0 && (
        <Link className="r-ask" href="/admin/ddas?saring=waiting">
          {waiting} aspirasi perlu ditanggapi <ChevronRight />
        </Link>
      )}
      <div className="r-dash">
        {can(data, 'ddas') && (
          <section className="v4-panel v4-monitor">
            <header>
              <div>
                <h2>Status aspirasi</h2>
                <p>{dashboardCases.length} aspirasi</p>
              </div>
              <select
                value={dashboardUnit}
                onChange={(event) => setDashboardUnit(event.target.value)}
                aria-label="Saring unit penanggung jawab"
              >
                <option value="Semua">Semua Unit</option>
                {[...new Set(liveCases.map((item) => item[4]))].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <select
                value={dashboardPeriod}
                onChange={(event) => setDashboardPeriod(event.target.value)}
                aria-label="Saring tanggal aspirasi"
              >
                <option value="Semua">Semua Tanggal</option>
                {dashboardDates.map((date) => (
                  <option value={date} key={date}>
                    {date}
                  </option>
                ))}
              </select>
            </header>
            <div className="m-dash-flow">
              <figure>
                <ScaleFigure
                  left={dashboardCases.length - finished}
                  right={finished}
                />
                <figcaption>
                  <span>Belum selesai</span>
                  <span>Selesai</span>
                </figcaption>
              </figure>
              <ul className="r-flow">
                {workflowStatuses.map((status) => {
                  const count = dashboardCases.filter(
                    (item) => item[3] === status,
                  ).length;
                  const percentage = dashboardCases.length
                    ? Math.round((count / dashboardCases.length) * 100)
                    : 0;
                  return (
                    <li key={status} data-status={status}>
                      <span>{status}</span>
                      <i
                        style={
                          { '--share': percentage / 100 } as React.CSSProperties
                        }
                      />
                      <strong>
                        <CountUp value={count} />
                      </strong>
                      <small>{percentage}%</small>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}
        <section className="v4-panel r-inbox">
          <header>
            <h2>Notifikasi terbaru</h2>
            <Link href="/admin/notifications">
              Lihat semua <ChevronRight />
            </Link>
          </header>
          <ul>
            {data.notifications.slice(0, 5).map((item) => (
              <li key={item.id} className={item.read_at ? '' : 'unread'}>
                <b>{item.title}</b>
                <small>
                  {new Intl.DateTimeFormat('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(item.created_at))}
                </small>
              </li>
            ))}
          </ul>
          {!data.notifications.length && (
            <p className="r-quiet">Belum ada notifikasi.</p>
          )}
        </section>
      </div>
      {can(data, 'ddas') && (
        <div className="v4-dashboard-grid v9-dashboard-single">
          <section className="v4-panel">
            <header>
              <div>
                <h2>Aspirasi terbaru</h2>
              </div>
              <Link href="/admin/ddas">
                Lihat semua <ChevronRight />
              </Link>
            </header>
            <div className="v4-table">
              <div>
                <b>No. Tiket</b>
                <b>Perihal</b>
                <b>Prioritas</b>
                <b>Status</b>
                <b>Unit</b>
                <b>Masuk</b>
              </div>
              {dashboardCases.map((r) => (
                <Link
                  href={`/admin/ddas?tiket=${encodeURIComponent(r[0])}`}
                  key={r[0]}
                >
                  {r.map((x, i) => (
                    <span key={i}>
                      {i === 3 ? (
                        <span className="r-status" data-status={x}>
                          {x}
                        </span>
                      ) : (
                        x
                      )}
                    </span>
                  ))}
                </Link>
              ))}
              {!dashboardCases.length && (
                <p className="v5-filter-empty">
                  Tidak ada aspirasi yang cocok.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function CmsEditorV4() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [selectedId, setSelectedId] = useState('');
  const selected = data.contents.find((item) => item.id === selectedId);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [bodyEdited, setBodyEdited] = useState(false);
  const [contentTypeId, setContentTypeId] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<ContentMedia[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [dirty, setDirty] = useState(false);
  useLeaveWarning(dirty);
  const typeKey = data.contentTypes.find(
    (item) => item.id === contentTypeId,
  )?.key;
  const publisher = can(data, 'publish');
  const reviewing = !publisher && selected?.status === 'in_review';
  const ready = Boolean(
    title.trim() && slug.trim() && contentTypeId && !reviewing,
  );
  /** Keeps the address in step with the publication that is open. */
  const show = (id: string) => {
    window.history.replaceState(
      null,
      '',
      id ? `/admin/cms?id=${encodeURIComponent(id)}` : '/admin/cms',
    );
    setSelectedId(id);
  };
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const wanted = params.get('id');
    const requestedType = params.get('type');
    if (wanted) setSelectedId(wanted);
    if (!wanted && requestedType) {
      const match = data.contentTypes.find(
        (item) => item.key === requestedType,
      );
      if (match) setContentTypeId(match.id);
    }
  }, [data.contentTypes]);
  useEffect(() => {
    if (!selected) return;
    setBodyEdited(false);
    setTitle(selected.title);
    setSlug(selected.slug);
    setSummary(selected.summary);
    setContentTypeId(selected.content_type_id ?? '');
    setVisibility(selected.visibility ?? 'public');
    setDirty(false);
    const saved = selected.body as {
      blocks?: { text?: string }[];
      attachments?: Array<ContentMedia & { publicUrl?: string }>;
    };
    setBodyText(
      typeof selected.body === 'string'
        ? selected.body
        : (saved.blocks ?? []).map((b) => b.text ?? '').join('\n\n'),
    );
    setAttachments(
      (saved.attachments ?? []).map((m) => ({
        ...m,
        url: m.url ?? m.publicUrl ?? '',
      })),
    );
    setFiles([]);
  }, [selected?.id]);
  const save = async (status: 'draft' | 'published', submit = false) => {
    if (!ready) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const uploaded = await uploadFiles(
        await Promise.all(files.map((file) => shrinkPhoto(file))),
        'public-media',
        8 - attachments.length,
        20 * 1024 * 1024,
      );
      const all = [
        ...attachments,
        ...uploaded.map((m) => ({
          url: m.publicUrl,
          name: m.name,
          mimeType: m.mimeType,
          assetId: m.assetId,
        })),
      ];
      setAttachments(all);
      setFiles([]);
      const savedContent = await runAction(
        'content.save',
        {
          id: selected?.id ?? '',
          title: title.trim(),
          slug: slug.trim(),
          summary: summary.trim(),
          body: {
            ...(typeof selected?.body === 'object' ? selected.body : {}),
            schemaVersion: 1,
            blocks:
              !bodyEdited &&
              typeof selected?.body === 'object' &&
              selected.body &&
              'blocks' in selected.body
                ? selected.body.blocks
                : [{ type: 'paragraph', text: bodyText }],
            attachments: all.map((m) => ({ ...m, publicUrl: m.url })),
          },
          status,
          contentTypeId,
          unitId:
            selected?.unit_id ??
            (can(data, 'contentAll') ? '' : (data.me?.unitIds?.[0] ?? '')),
          language: selected?.language ?? 'id',
          visibility,
        },
        status === 'published'
          ? 'Tulisan sudah tampil di situs.'
          : 'Draf tersimpan dan belum tampil di situs.',
      );
      setDirty(false);
      if (savedContent?.id) {
        show(savedContent.id);
        if (submit)
          await runAction(
            'approval.submit',
            { id: savedContent.id },
            'Tulisan diajukan ke Sekretaris.',
          );
      }
    } catch (e) {
      setMediaError(
        e instanceof Error ? e.message : 'Tulisan belum tersimpan.',
      );
    } finally {
      setMediaBusy(false);
    }
  };
  const exportContent = () => {
    const blob = new Blob(
      [JSON.stringify({ title, slug, summary, body: bodyText }, null, 2)],
      { type: 'application/json' },
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug || 'konten'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="v4-admin-content">
      <PageTitle
        title={selected ? 'Edit publikasi' : 'Publikasi baru'}
        copy={
          dirty
            ? 'Ada perubahan yang belum disimpan'
            : selected
              ? `${contentStatus(selected.status)} · terakhir diubah ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(selected.updated_at))}`
              : publisher
                ? 'Isi judul dan tulisan, lalu simpan sebagai draf atau terbitkan.'
                : 'Isi judul dan tulisan, lalu ajukan ke Sekretaris untuk diterbitkan.'
        }
        actions={
          <>
            <button
              type="button"
              disabled={mediaBusy || !ready}
              onClick={() => {
                if (
                  selected?.status === 'published' &&
                  !confirm(
                    'Tulisan ini akan hilang dari situs sampai diterbitkan lagi. Lanjutkan?',
                  )
                )
                  return;
                void save('draft');
              }}
            >
              <Save />{' '}
              {selected?.status === 'published'
                ? 'Tarik ke draf'
                : 'Simpan draf'}
            </button>
            {selected?.status === 'published' && (
              <a
                href={
                  typeKey === 'program'
                    ? `/program/${selected.slug}`
                    : typeKey === 'd-trace'
                      ? '/d-trace'
                      : typeKey === 'd-dar'
                        ? '/d-dar'
                        : `/berita/${selected.slug}`
                }
                target="_blank"
                rel="noreferrer"
              >
                Lihat di situs
              </a>
            )}
            <button
              className="primary"
              disabled={mediaBusy || !ready}
              onClick={() =>
                void (publisher ? save('published') : save('draft', true))
              }
            >
              {mediaBusy
                ? 'Menyimpan…'
                : !publisher
                  ? 'Ajukan persetujuan'
                  : selected?.status === 'published'
                    ? 'Simpan perubahan'
                    : 'Terbitkan'}
            </button>
          </>
        }
      />
      <AdminNotice
        loading={loading}
        error={mediaError || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      {reviewing && (
        <p className="v5-admin-message" role="status">
          Tulisan ini sedang ditinjau, jadi belum bisa diubah.
        </p>
      )}
      <Missing
        items={[
          !title.trim() && 'judul',
          !slug.trim() && 'alamat halaman',
          !contentTypeId && 'jenis tulisan',
        ]}
      />
      <label className="r-picker">
        Tulisan yang dibuka
        <select
          value={selectedId}
          disabled={mediaBusy}
          onChange={(event) => {
            window.location.assign(
              event.target.value
                ? '/admin/cms?id=' + encodeURIComponent(event.target.value)
                : '/admin/cms',
            );
          }}
        >
          <option value="">Tulisan baru</option>
          {data.contents
            .filter(
              (item) =>
                item.content_type === 'berita' ||
                item.content_type === 'd-sight' ||
                item.id === selectedId,
            )
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({contentStatus(item.status)})
              </option>
            ))}
        </select>
      </label>
      <div className="v4-editor-grid" onChange={() => setDirty(true)}>
        <section className="v4-panel v4-editor">
          <h2>Tulisan</h2>
          <div className="v4-form-two">
            <label>
              Judul
              <input
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (!selected)
                    setSlug(
                      event.target.value
                        .toLowerCase()
                        .normalize('NFKD')
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, ''),
                    );
                }}
              />
            </label>
            <label>
              Alamat halaman (terisi otomatis)
              <input
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
              />
            </label>
          </div>
          <label>
            Ringkasan di daftar berita (opsional)
            <textarea
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
          </label>
          <div className="v4-form-four">
            <label>
              Jenis tulisan
              <select
                value={contentTypeId}
                onChange={(event) => setContentTypeId(event.target.value)}
              >
                <option value="">Pilih jenis</option>
                {data.contentTypes
                  .filter(
                    (item) =>
                      ['berita', 'd-sight'].includes(item.key) ||
                      item.id === selected?.content_type_id,
                  )
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {contentType(item.key, item.name)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label>
            Isi tulisan
            <textarea
              className="v4-rich-body"
              dir="ltr"
              style={{ textAlign: 'left', direction: 'ltr' }}
              value={bodyText}
              onChange={(event) => {
                setBodyEdited(true);
                setBodyText(event.target.value);
              }}
            />
          </label>
        </section>
        <section className="v4-panel v4-media-editor">
          <h2>Gambar dan lampiran</h2>
          <EditableMedia
            items={attachments}
            onChange={(items) => {
              setAttachments(items);
              setDirty(true);
            }}
            files={files}
            onFilesChange={setFiles}
            documents={
              data.contentTypes.find((item) => item.id === contentTypeId)
                ?.key === 'd-sight'
            }
            disabled={mediaBusy}
          />
        </section>
        <aside>
          <section className="v4-panel v4-preview">
            <h2>Tampilan di daftar</h2>
            <Badge>
              {contentType(
                data.contentTypes.find((item) => item.id === contentTypeId)
                  ?.key,
                'Jenis belum dipilih',
              )}
            </Badge>
            <h3>{title || 'Judul tulisan'}</h3>
            <p>{summary || 'Ringkasan tampil di sini.'}</p>
          </section>
          <section className="v4-panel v4-danger">
            <h2>Lainnya</h2>
            <button
              type="button"
              disabled={!selected}
              onClick={() => {
                show('');
                setBodyEdited(true);
                setDirty(true);
                setTitle(`${title} (Salinan)`);
                setSlug(`${slug}-salinan`);
              }}
            >
              Buat salinan
            </button>
            <button type="button" onClick={exportContent}>
              Unduh cadangan
            </button>
            <button
              type="button"
              disabled={!dirty}
              onClick={() => location.reload()}
            >
              Batalkan perubahan
            </button>
            <button
              disabled={!selected}
              onClick={() =>
                selected &&
                confirm(
                  `Hapus “${selected.title}”? Tulisan akan hilang dari situs.`,
                ) &&
                void runAction(
                  'content.delete',
                  { id: selected.id },
                  'Tulisan dihapus.',
                ).then(
                  () => {
                    show('');
                    setAttachments([]);
                    setFiles([]);
                    setDirty(false);
                    setTitle('');
                    setSlug('');
                    setSummary('');
                    setBodyText('');
                  },
                  () => undefined,
                )
              }
            >
              <Trash2 /> Hapus tulisan
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

const sourceLabel = (type: string) =>
  ({ page: 'Beranda', publication: 'Publikasi' })[type] ?? type;

export function CommentsV4() {
  const { data, loading, error, failed, reload } = useAdminPortal();
  const comments = data.comments.map((item) => ({
    id: item.id,
    threadId: item.thread_id,
    parentId: item.parent_id,
    author:
      item.display_mode === 'anonymous'
        ? 'Anonim'
        : item.display_name || 'Pengguna',
    status:
      item.status === 'pending'
        ? 'Perlu ditinjau'
        : item.status === 'published'
          ? 'Tampil'
          : item.status === 'rejected'
            ? 'Ditolak'
            : item.status === 'deleted'
              ? 'Dihapus'
              : item.status,
    body: item.body,
    source: sourceLabel(item.resource_type),
    date: new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(
      new Date(item.created_at),
    ),
    createdAt: item.created_at,
    reports: Number(item.report_count ?? 0),
  }));
  const [source, setSource] = useState('Semua');
  const [status, setStatus] = useState('Semua');
  const [sort, setSort] = useState('Terbaru');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const filtered = useMemo(
    () =>
      comments
        .filter(
          (item) =>
            (source === 'Semua' || item.source === source) &&
            (status === 'Semua' ||
              (status === 'Dilaporkan'
                ? item.reports > 0 && item.status !== 'Dihapus'
                : item.status === status)) &&
            `${item.author} ${item.body}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .sort((a, b) =>
          sort === 'Terlama'
            ? a.createdAt.localeCompare(b.createdAt)
            : b.createdAt.localeCompare(a.createdAt),
        ),
    [comments, source, status, query, sort],
  );
  const active = filtered.find((item) => item.id === selected) ?? filtered[0];
  const replies = comments.filter(
    (item) =>
      active &&
      item.threadId === active.threadId &&
      item.parentId === active.id,
  );
  async function deleteComment() {
    if (!active || !reason.trim()) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const response = await fetch('/api/admin/comments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commentId: active.id,
          status: 'deleted',
          reasonCode: 'other',
          reasonDetail: reason.trim(),
        }),
      });
      if (!response.ok) throw new Error('delete_failed');
      setDeleting(false);
      setReason('');
      setMessage('Komentar dihapus dari situs.');
      await reload();
    } catch {
      setProblem('Komentar belum terhapus. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v4-admin-content">
      <PageTitle
        title="Komentar"
        copy="Komentar langsung tampil di situs. Hapus yang melanggar ketentuan."
      />
      <AdminNotice
        loading={loading}
        error={problem || error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <div className="v4-comment-stats">
        {[
          ['Semua komentar', String(comments.length)],
          [
            'Tampil',
            String(comments.filter((x) => x.status === 'Tampil').length),
          ],
          [
            'Dilaporkan',
            String(
              comments.filter((x) => x.reports > 0 && x.status !== 'Dihapus')
                .length,
            ),
          ],
          [
            'Dihapus',
            String(comments.filter((x) => x.status === 'Dihapus').length),
          ],
        ].map((x) => (
          <article key={x[0]}>
            <MessageSquare />
            <span>
              {x[0]}
              <b>{x[1]}</b>
            </span>
          </article>
        ))}
      </div>
      <div className="v4-comment-filters">
        <select
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
            setSelected('');
          }}
          aria-label="Saring berdasarkan sumber"
        >
          <option value="Semua">Semua halaman</option>
          {[...new Set(comments.map((item) => item.source))].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setSelected('');
          }}
          aria-label="Saring berdasarkan status"
        >
          <option value="Semua">Semua status</option>
          <option value="Dilaporkan">Dilaporkan pembaca</option>
          <option value="Tampil">Tampil</option>
          <option value="Dihapus">Dihapus</option>
        </select>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          aria-label="Urutkan komentar"
        >
          <option>Terbaru</option>
          <option>Terlama</option>
        </select>
        <label>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected('');
            }}
            aria-label="Cari komentar"
            placeholder="Cari isi atau nama"
          />
          <Search />
        </label>
        <button
          type="button"
          onClick={() => {
            setSource('Semua');
            setStatus('Semua');
            setQuery('');
            setSelected('');
          }}
        >
          Hapus saringan
        </button>
      </div>
      <div className="v4-comments-grid">
        <section className="v4-panel">
          <h2>Daftar komentar</h2>
          {filtered.map((item) => (
            <button
              type="button"
              className={`v4-comment-row ${active?.id === item.id ? 'selected' : ''}`}
              aria-pressed={active?.id === item.id}
              key={item.id}
              onClick={() => {
                setSelected(item.id);
                setDeleting(false);
                setReason('');
                // On a phone the preview sits below the list.
                if (window.matchMedia('(max-width: 900px)').matches)
                  requestAnimationFrame(() =>
                    document
                      .querySelector('.v4-thread')
                      ?.scrollIntoView({ block: 'start' }),
                  );
              }}
            >
              <span>{item.author.slice(0, 2)}</span>
              <div>
                <p>
                  <b>{item.body}</b>
                </p>
                <small>
                  {item.author} · {item.source} · {item.status}
                  {item.reports > 0 && ` · ${item.reports} laporan`}
                </small>
              </div>
              <time>{item.date}</time>
            </button>
          ))}
          {!filtered.length && (
            <p className="v5-filter-empty">Tidak ada komentar yang cocok.</p>
          )}
        </section>
        <section className="v4-panel v4-thread r-anchor">
          {active ? (
            <>
              <h2>Isi komentar</h2>
              <article>
                <b>{active.author}</b>
                <small>
                  {active.date} · {active.status}
                </small>
                <p>{active.body}</p>
              </article>
              {replies.length > 0 && <p>{replies.length} balasan</p>}
              {replies.map((reply) => (
                <article className="reply" key={reply.id}>
                  <b>{reply.author}</b>
                  <small>{reply.date}</small>
                  <p>{reply.body}</p>
                </article>
              ))}
              {active.status !== 'Dihapus' && !deleting && (
                <footer>
                  <button type="button" onClick={() => setDeleting(true)}>
                    <Trash2 /> Hapus komentar
                  </button>
                </footer>
              )}
              {deleting && (
                <div className="v5-admin-form r-confirm">
                  <label>
                    Alasan menghapus
                    <input
                      value={reason}
                      list="delete-reasons"
                      autoFocus
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Contoh: membuka data pribadi"
                    />
                  </label>
                  <datalist id="delete-reasons">
                    <option value="Menghina atau mengancam" />
                    <option value="Membuka data pribadi" />
                    <option value="Spam atau iklan" />
                    <option value="Informasi keliru" />
                  </datalist>
                  <p>Komentar hilang dari situs. Balasannya tetap tampil.</p>
                  <div className="r-actions">
                    <button
                      type="button"
                      className="danger"
                      disabled={busy || !reason.trim()}
                      onClick={() => void deleteComment()}
                    >
                      {busy ? 'Menghapus…' : 'Hapus dari situs'}
                    </button>
                    <button type="button" onClick={() => setDeleting(false)}>
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="v5-filter-empty">Pilih komentar untuk membacanya.</p>
          )}
        </section>
      </div>
    </div>
  );
}
