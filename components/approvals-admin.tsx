'use client';
import Link from 'next/link';
import { useState } from 'react';
import { type AdminPortalSnapshot, can } from '@/lib/admin-portal';
import { contentStatus } from '@/lib/labels';
import { AdminNotice } from './admin-notice';
import { useAdminPortal } from './use-admin-portal';

type Approval = AdminPortalSnapshot['approvals'][number];
const moment = (value: string) =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
const plainText = (body: unknown) =>
  typeof body === 'object' && body && 'blocks' in body
    ? (body.blocks as Array<{ text?: string }>)
        .map((block) => block.text ?? '')
        .join('\n\n')
    : String(body ?? '');
const outcome = (item: Approval) =>
  item.status === 'pending'
    ? item.stage === 'super_admin'
      ? 'Menunggu Super Admin'
      : 'Menunggu Sekretaris'
    : item.status === 'approved'
      ? item.decision_source === 'system_fallback'
        ? 'Terbit otomatis setelah 48 jam'
        : 'Disetujui'
      : item.status === 'cancelled'
        ? 'Dibatalkan'
        : 'Perlu diperbaiki';

function Decision({
  item,
  runAction,
}: {
  item: Approval;
  runAction: ReturnType<typeof useAdminPortal>['runAction'];
}) {
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  async function decide(decision: string, success: string) {
    setBusy(true);
    await runAction(
      'approval.decide',
      { id: item.id, decision, message: note.trim() },
      success,
    ).catch(() => undefined);
    setBusy(false);
  }
  return (
    <article className="r-approval">
      <h3>{item.title}</h3>
      <small>
        {item.unit_name} · {item.requested_by} · diajukan{' '}
        {moment(item.created_at)}
      </small>
      <details>
        <summary>Baca tulisan</summary>
        <p>{plainText(item.body) || item.summary}</p>
      </details>
      {item.can_decide ? (
        <>
          {asking && (
            <label>
              Apa yang perlu diperbaiki?
              <textarea
                value={note}
                maxLength={2000}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          )}
          <div className="r-actions">
            {asking ? (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !note.trim()}
                  onClick={() =>
                    void decide(
                      'changes_requested',
                      'Catatan terkirim ke unit.',
                    )
                  }
                >
                  Kirim catatan
                </button>
                <button type="button" onClick={() => setAsking(false)}>
                  Batal
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void decide('approved', 'Tulisan sudah terbit di situs.')
                  }
                >
                  {busy ? 'Menyimpan…' : 'Setujui dan terbitkan'}
                </button>
                <button type="button" onClick={() => setAsking(true)}>
                  Minta perbaikan
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="r-quiet">
          {outcome(item)} sampai{' '}
          {moment(
            item.stage === 'super_admin'
              ? item.super_admin_deadline_at
              : item.secretary_deadline_at,
          )}
          .
        </p>
      )}
    </article>
  );
}

export function ApprovalsAdmin() {
  const { data, loading, error, failed, message, reload, runAction } =
    useAdminPortal();
  const [busy, setBusy] = useState('');
  const units = data.me?.unitIds ?? [];
  const writer = units.length > 0 && !can(data, 'publish');
  const mine = data.contents.filter((item) =>
    units.includes(item.unit_id ?? ''),
  );
  const pending = data.approvals.filter((item) => item.status === 'pending');
  const decided = data.approvals.filter((item) => item.status !== 'pending');
  const lastNote = (contentId: string) =>
    decided.find(
      (item) =>
        item.content_id === contentId && item.status === 'changes_requested',
    )?.reason;
  return (
    <div className="v4-admin-content">
      <header className="v4-admin-title">
        <div>
          <h1>Tulisan Unit</h1>
          <p>
            Tulisan dari unit DPM diputuskan Sekretaris dalam 36 jam, lalu Super
            Admin dalam 12 jam. Bila tidak ada keputusan, tulisan terbit
            otomatis.
          </p>
        </div>
        {writer && (
          <div>
            <Link className="primary" href="/admin/cms?type=berita">
              Tulis baru
            </Link>
          </div>
        )}
      </header>
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      {writer && (
        <section className="v4-panel">
          <header>
            <h2>Tulisan unit Anda</h2>
          </header>
          <div className="v5-admin-list r-rows">
            {mine.map((item) => {
              const open = ['draft', 'changes_requested'].includes(item.status);
              const note =
                item.status === 'changes_requested' && lastNote(item.id);
              return (
                <article key={item.id}>
                  <span>
                    <b>{item.title}</b>
                    <small>{contentStatus(item.status)}</small>
                    {note && <p>Catatan: {note}</p>}
                  </span>
                  {open && (
                    <button
                      type="button"
                      disabled={busy === item.id}
                      onClick={() => {
                        setBusy(item.id);
                        void runAction(
                          'approval.submit',
                          { id: item.id },
                          'Tulisan diajukan ke Sekretaris.',
                        )
                          .catch(() => undefined)
                          .finally(() => setBusy(''));
                      }}
                    >
                      Ajukan
                    </button>
                  )}
                  <Link href={`/admin/cms?id=${item.id}`}>
                    {open ? 'Edit' : 'Buka'}
                  </Link>
                </article>
              );
            })}
            {!mine.length && !loading && !failed && (
              <p className="v5-filter-empty">Belum ada tulisan.</p>
            )}
          </div>
        </section>
      )}
      <section className="v4-panel">
        <header>
          <h2>Menunggu keputusan</h2>
        </header>
        {pending.map((item) => (
          <Decision key={item.id} item={item} runAction={runAction} />
        ))}
        {!pending.length && !loading && !failed && (
          <p className="v5-filter-empty">Tidak ada tulisan yang menunggu.</p>
        )}
      </section>
      {decided.length > 0 && (
        <section className="v4-panel">
          <header>
            <h2>Sudah diputuskan</h2>
          </header>
          <div className="v5-admin-list">
            {decided.slice(0, 20).map((item) => (
              <article key={item.id}>
                <span>
                  <b>{item.title}</b>
                  <small>
                    {outcome(item)}
                    {item.decision_at && ` · ${moment(item.decision_at)}`}
                    {item.unit_name && ` · ${item.unit_name}`}
                  </small>
                </span>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
