'use client';

import { useEffect, useState } from 'react';
import { ddasStatus, ratingLabel } from '@/lib/labels';
import { DevicePush } from './device-push';
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  FileUp,
  LockKeyhole,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';

type Result = {
  ticket: string;
  status: string;
  submittedAt: string;
  timeline: Array<{ state: string; message: string; occurredAt: string }>;
  replies: Array<{ body: string; createdAt: string }>;
  canReply: boolean;
  canRate: boolean;
  rating: string | null;
};
type Codes = { ticket: string; secret: string };
type ApiResult = {
  ok: boolean;
  data?: Result;
  message?: string;
  requestId: string;
};
async function track(codes: Codes) {
  const response = await fetch('/api/ddas/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(codes),
  });
  const payload = (await response.json()) as ApiResult;
  if (!response.ok || !payload.ok || !payload.data)
    throw new Error(payload.message ?? 'Kode tidak dapat diverifikasi.');
  return payload.data;
}
const problem = (reason: unknown, fallback: string) =>
  reason instanceof TypeError || reason instanceof SyntaxError
    ? 'Koneksi ke layanan terputus. Coba lagi sebentar lagi.'
    : reason instanceof Error
      ? reason.message
      : fallback;
const day = (value: string) =>
  new Date(value).toLocaleDateString('id-ID', { dateStyle: 'long' });

/** Finds both codes in a copied or downloaded proof of submission. */
function readProof(text: string) {
  const ticket = text.match(/D-DAS-\d{4}-[A-Z0-9]{20,}/i)?.[0];
  const secret = text.match(/kode pelacakan\s*:?\s*(\S{32,128})/i)?.[1];
  return ticket && secret ? { ticket: ticket.toUpperCase(), secret } : null;
}

export function TrackingForm() {
  const [result, setResult] = useState<Result | null>(null);
  // The codes that opened the result, even if the fields change afterwards.
  const [codes, setCodes] = useState<Codes>({ ticket: '', secret: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [ticket, setTicket] = useState('');
  const [secret, setSecret] = useState('');
  const [visible, setVisible] = useState(false);
  const [filled, setFilled] = useState('');
  function fill(text: string) {
    const proof = readProof(text);
    if (!proof) return false;
    setTicket(proof.ticket);
    setSecret(proof.secret);
    setError('');
    setFilled('Kedua kode sudah terisi. Tekan Lacak aspirasi.');
    return true;
  }
  const paste = (event: React.ClipboardEvent) => {
    if (fill(event.clipboardData.getData('text'))) event.preventDefault();
  };
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ ticket: string; secret: string }>)
        .detail;
      setTicket(detail.ticket);
      setSecret(detail.secret);
      setFilled('Kedua kode sudah terisi. Tekan Lacak aspirasi.');
    };
    window.addEventListener('ddas:track', listener);
    return () => window.removeEventListener('ddas:track', listener);
  }, []);
  return (
    <div className="tracking-card">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setError('');
          setFilled('');
          setResult(null);
          setPending(true);
          try {
            const used = { ticket, secret };
            setResult(await track(used));
            setCodes(used);
          } catch (reason) {
            setError(problem(reason, 'Kode tidak dapat diverifikasi.'));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="r-proof">
          <FileUp />
          <span>
            <b>Punya file bukti pengiriman?</b>
            <small>Pilih filenya, kedua kode terisi otomatis.</small>
          </span>
          <input
            type="file"
            accept=".txt,text/plain"
            onChange={async (event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file && !fill(await file.text()))
                setError(
                  'File ini tidak berisi nomor tiket dan kode pelacakan.',
                );
              input.value = '';
            }}
          />
        </label>
        {filled && (
          <p className="r-filled" role="status">
            {filled}
          </p>
        )}
        <label htmlFor="ticket">Nomor tiket</label>
        <input
          id="ticket"
          name="ticket"
          required
          placeholder="D-DAS-2026-XXXXXXXXXXXXXXXXXXXX"
          autoComplete="off"
          value={ticket}
          onPaste={paste}
          onChange={(e) => setTicket(e.target.value)}
        />
        <label htmlFor="secret">Kode pelacakan</label>
        <div className="r-secret">
          <input
            id="secret"
            name="secret"
            required
            placeholder="Tempel kode dari bukti pengiriman"
            type={visible ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            minLength={32}
            value={secret}
            onPaste={paste}
            onChange={(e) => setSecret(e.target.value)}
          />
          <button
            type="button"
            aria-label={visible ? 'Sembunyikan kode' : 'Tampilkan kode'}
            aria-pressed={visible}
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
        <button className="native-button" type="submit" disabled={pending}>
          <Search /> {pending ? 'Mencari…' : 'Lacak aspirasi'}
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {result && (
        <TrackingResult
          key={result.ticket}
          result={result}
          codes={codes}
          onChange={setResult}
        />
      )}
      <p className="tracking-security">
        <LockKeyhole /> Hanya pemegang kedua kode yang bisa melihat perkembangan
        ini.
      </p>
    </div>
  );
}

function TrackingResult({
  result,
  codes,
  onChange,
}: {
  result: Result;
  codes: Codes;
  onChange: (result: Result) => void;
}) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();
  const steps = [
    ...result.timeline.map((item) => ({
      at: item.occurredAt,
      title: ddasStatus(item.state),
      text: item.message,
      own: false,
    })),
    ...result.replies.map((item) => ({
      at: item.createdAt,
      title: 'Balasan Anda',
      text: item.body,
      own: true,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at) || Number(b.own) - Number(a.own));
  async function respond(body: { message: string } | { rating: string }) {
    setBusy(true);
    setNote(undefined);
    try {
      const response = await fetch('/api/ddas/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...codes, ...body }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        message: string;
      };
      if (!payload.ok) throw new Error(payload.message);
      if ('message' in body) setReply('');
      setNote({ ok: true, text: payload.message });
      onChange(await track(codes));
    } catch (reason) {
      setNote({ ok: false, text: problem(reason, 'Belum terkirim.') });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tracking-result">
      <div aria-live="polite">
        <p className="form-eyebrow">Status terkini</p>
        <h2>{ddasStatus(result.status)}</h2>
        <p>
          Tiket <b>{result.ticket}</b>
        </p>
        {result.status === 'waiting_for_information' && (
          <p className="r-ask">
            DPM menunggu jawaban Anda sebelum bisa melanjutkan. Tulis di kolom
            balasan di bawah.
          </p>
        )}
      </div>
      {result.canReply && <DevicePush receipt={codes} />}
      <div className="timeline">
        {steps.map((item) => (
          <div className="done" key={`${item.title}-${item.at}`}>
            {item.own ? <MessageSquare /> : <CheckCircle2 />}
            <span>
              <b>{item.title}</b>
              <small className="r-step">{item.text}</small>
              <small>{day(item.at)}</small>
            </span>
          </div>
        ))}
        {result.canReply && !result.canRate && (
          <div>
            <Circle />
            <span>
              <b>Langkah berikutnya</b>
              <small>
                Kabar baru dari DPM akan muncul di sini. Cek kembali dengan kode
                yang sama.
              </small>
            </span>
          </div>
        )}
      </div>
      {result.canRate && (
        <fieldset className="r-rate" disabled={busy}>
          <legend>Apakah penanganannya membantu?</legend>
          {(['helped', 'partly', 'not_yet'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={result.rating === key}
              onClick={() => void respond({ rating: key })}
            >
              {ratingLabel(key)}
            </button>
          ))}
          {result.rating && result.rating !== 'helped' && result.canReply && (
            <p>Ceritakan yang belum beres lewat balasan di bawah.</p>
          )}
        </fieldset>
      )}
      {result.canReply && (
        <form
          className="r-reply"
          onSubmit={(event) => {
            event.preventDefault();
            void respond({ message: reply });
          }}
        >
          <label htmlFor="reply">Balas DPM</label>
          <textarea
            id="reply"
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            aria-describedby="reply-help"
          />
          <p className="form-help" id="reply-help">
            Hanya dibaca pengurus yang menangani aspirasi ini. Jangan tulis nama
            bila ingin tetap anonim.
          </p>
          <button className="native-button" type="submit" disabled={busy}>
            <Send /> {busy ? 'Mengirim…' : 'Kirim balasan'}
          </button>
        </form>
      )}
      {note && (
        <p
          className={note.ok ? 'r-filled' : 'form-error'}
          role={note.ok ? 'status' : 'alert'}
        >
          {note.text}
        </p>
      )}
    </div>
  );
}
