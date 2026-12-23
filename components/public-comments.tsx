'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Flag, MessageCircle, Send, Trash2 } from 'lucide-react';
import { Avatar } from './avatar';
import { useAccount } from './use-account';

type Comment = {
  id: string;
  parent_id: string | null;
  depth: number;
  display_name: string | null;
  avatar: string | null;
  body: string;
  published_at: string | null;
  delete_tombstone: boolean;
  mine: boolean;
};

const reportReasons = [
  ['spam', 'Spam atau iklan'],
  ['harassment', 'Menghina atau mengancam'],
  ['privacy', 'Membuka data pribadi'],
  ['misinformation', 'Informasi keliru'],
  ['other', 'Alasan lain'],
] as const;

export function PublicComments({ slug }: { slug: string }) {
  const threadKey = `publication:${slug}`;
  const [comments, setComments] = useState<Comment[]>([]);
  const [status, setStatus] = useState('Memuat diskusi…');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const { account, loading } = useAccount();
  const login = `/masuk?kembali=/berita/${slug}`;
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reported, setReported] = useState<Record<string, string>>({});
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const replied = comments.find((item) => item.id === replyTo);
  async function report(commentId: string, category: string) {
    const note = (text: string) =>
      setReported((all) => ({ ...all, [commentId]: text }));
    note('Mengirim laporan…');
    try {
      const response = await fetch('/api/comments/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, category, detail: '' }),
      });
      const result = (await response.json()) as { message?: string };
      note(
        response.ok
          ? 'Laporan diterima. Admin akan memeriksanya.'
          : (result.message ?? 'Laporan belum terkirim. Coba lagi.'),
      );
      if (response.ok) setReporting(null);
    } catch {
      note('Laporan belum terkirim. Periksa koneksi, lalu coba lagi.');
    }
  }
  async function remove(commentId: string) {
    setReceipt('');
    const response = await fetch('/api/comments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commentId }),
    }).catch(() => null);
    const result = (await response?.json().catch(() => null)) as {
      ok: boolean;
      message: string;
    } | null;
    setDeleting(null);
    setReceipt(
      result?.message ?? 'Komentar belum terhapus. Periksa koneksi Anda.',
    );
    if (replyTo === commentId) setReplyTo(null);
    if (result?.ok) await load();
  }
  const load = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/comments?threadKey=${encodeURIComponent(threadKey)}`,
        { cache: 'no-store' },
      );
      const result = (await response.json()) as {
        ok: boolean;
        data?: Comment[];
        message?: string;
      };
      if (!response.ok || !result.ok)
        throw new Error(result.message ?? 'Diskusi belum dapat dimuat.');
      setComments(result.data ?? []);
      setStatus('');
    } catch (reason) {
      setStatus(
        reason instanceof Error
          ? reason.message
          : 'Diskusi belum dapat dimuat.',
      );
    }
  }, [threadKey]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section className="public-comments" aria-labelledby="discussion-title">
      <header>
        <div>
          <h2 id="discussion-title">Tanggapan mahasiswa</h2>
        </div>
        <span>{comments.length} komentar</span>
      </header>
      <p className="comments-policy">
        Siapa pun bisa membaca komentar di sini. Untuk hal pribadi, kirim lewat{' '}
        <a href="/ddas">D-DAS</a>.
      </p>
      {receipt && (
        <div className="comment-receipt" role="status">
          <b>{receipt}</b>
        </div>
      )}
      {status && (
        <div className="comment-empty" role="status">
          {status}
        </div>
      )}
      {!status && !comments.length && (
        <div className="comment-empty">Belum ada komentar</div>
      )}
      <div className="comment-list">
        {comments.map((comment) => (
          <article
            key={comment.id}
            style={{ marginLeft: `${Math.min(comment.depth, 3) * 24}px` }}
          >
            <div>
              <Avatar
                name={comment.display_name ?? 'Anonim'}
                src={comment.avatar}
              />
              <p>
                <b>
                  {comment.display_name ?? 'Anonim'}
                  {comment.mine && ' (Anda)'}
                </b>
                <small>
                  {comment.published_at
                    ? new Intl.DateTimeFormat('id-ID', {
                        dateStyle: 'medium',
                      }).format(new Date(comment.published_at))
                    : 'Baru saja'}
                </small>
              </p>
            </div>
            <p>{comment.body}</p>
            {!comment.delete_tombstone && (
              <footer>
                {account && comment.depth < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(comment.id);
                      bodyRef.current?.focus();
                    }}
                  >
                    Balas
                  </button>
                )}
                {comment.mine ? (
                  <button
                    type="button"
                    aria-expanded={deleting === comment.id}
                    onClick={() =>
                      setDeleting((id) =>
                        id === comment.id ? null : comment.id,
                      )
                    }
                  >
                    <Trash2 /> Hapus
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-expanded={reporting === comment.id}
                    onClick={() =>
                      setReporting((id) =>
                        id === comment.id ? null : comment.id,
                      )
                    }
                  >
                    <Flag /> Laporkan
                  </button>
                )}
              </footer>
            )}
            {deleting === comment.id && (
              <div
                className="r-report"
                role="group"
                aria-label="Hapus komentar"
              >
                <span>Hapus komentar ini? Tidak bisa dikembalikan.</span>
                <button type="button" onClick={() => void remove(comment.id)}>
                  Ya, hapus
                </button>
                <button type="button" onClick={() => setDeleting(null)}>
                  Batal
                </button>
              </div>
            )}
            {reporting === comment.id && (
              <div
                className="r-report"
                role="group"
                aria-label="Alasan laporan"
              >
                <span>Apa masalahnya?</span>
                {reportReasons.map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => void report(comment.id, key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {reported[comment.id] && (
              <p role="status">{reported[comment.id]}</p>
            )}
          </article>
        ))}
      </div>
      {!account && !loading && (
        <div className="comment-form r-comment-login">
          <p>Log in dengan akun Google untuk menulis atau membalas komentar.</p>
          <Link className="native-button" href={login}>
            Log In
          </Link>
        </div>
      )}
      {account && (
        <form
          className="comment-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setError('');
            setSending(true);
            const form = event.currentTarget;
            const data = new FormData(form);
            try {
              const response = await fetch('/api/comments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  threadKey,
                  parentId: replyTo,
                  anonymous,
                  body: data.get('body'),
                }),
              });
              const result = (await response.json()) as {
                ok: boolean;
                message?: string;
              };
              if (!response.ok || !result.ok)
                throw new Error(result.message ?? 'Komentar belum terkirim.');
              setReceipt(result.message ?? 'Komentar Anda sudah tampil.');
              form.reset();
              setReplyTo(null);
              await load();
            } catch (reason) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : 'Komentar belum terkirim.',
              );
            } finally {
              setSending(false);
            }
          }}
        >
          <div className="comment-form-title">
            <MessageCircle />
            <div>
              <b>
                {replyTo
                  ? `Balas ${replied?.display_name ?? 'Anonim'}`
                  : 'Tulis komentar'}
              </b>
              {replyTo && (
                <button type="button" onClick={() => setReplyTo(null)}>
                  Batalkan balasan
                </button>
              )}
            </div>
          </div>
          {error && (
            <div className="form-error-summary" role="alert">
              {error}
            </div>
          )}
          <label htmlFor={`comment-body-${slug}`}>Komentar</label>
          <textarea
            id={`comment-body-${slug}`}
            name="body"
            ref={bodyRef}
            minLength={2}
            maxLength={4000}
            rows={4}
            required
          />
          <fieldset className="r-comment-as">
            <legend>Tampil sebagai</legend>
            <label>
              <input
                type="radio"
                name="as"
                checked={!anonymous}
                onChange={() => setAnonymous(false)}
              />
              <Avatar name={account.name} src={account.avatar} />
              {account.name}
            </label>
            <label>
              <input
                type="radio"
                name="as"
                checked={anonymous}
                onChange={() => setAnonymous(true)}
              />
              <Avatar name="Anonim" src={null} />
              Anonim
            </label>
          </fieldset>
          {anonymous && (
            <small className="r-comment-note">
              Pembaca dan admin tidak melihat nama Anda. Sistem tetap mencatat
              akunnya supaya Anda bisa menghapus komentar ini.
            </small>
          )}
          <button className="native-button" type="submit" disabled={sending}>
            <Send />
            {sending ? 'Mengirim…' : 'Kirim komentar'}
          </button>
        </form>
      )}
    </section>
  );
}
