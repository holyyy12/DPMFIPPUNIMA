'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, LockKeyhole, Send } from 'lucide-react';
import { ddasCategories } from '@/lib/domain/rules.mjs';
import { DevicePush } from './device-push';
import { launchPlane } from './motion';
import { useLeaveWarning } from './use-leave-warning';

type Receipt = { ticket: string; secret: string };
type ApiResult = {
  ok: boolean;
  data?: Receipt;
  message?: string;
  requestId: string;
};

export function DdasForm({ emailUpdates }: { emailUpdates: boolean }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [uploadMessage, setUploadMessage] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [bodyLength, setBodyLength] = useState(0);
  const [hasEmail, setHasEmail] = useState(false);
  const [dirty, setDirty] = useState(false);
  const receiptRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // One key per aspiration: sending again after a lost connection returns the
  // same ticket instead of creating a duplicate.
  const submissionKey = useRef('');

  useLeaveWarning(dirty);
  useEffect(() => {
    if (!receipt) return;
    receiptRef.current?.scrollIntoView({ block: 'start' });
    const mark = receiptRef.current?.querySelector('.success-icon');
    // Let the page settle on the receipt first, so the plane leaves from it.
    const timer = setTimeout(() => mark && launchPlane(mark), 550);
    return () => clearTimeout(timer);
  }, [receipt]);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'center' });
  }, [error]);

  if (receipt) {
    const text = `Nomor tiket: ${receipt.ticket}\nKode pelacakan: ${receipt.secret}`;
    return (
      <section className="receipt-card" aria-live="polite" ref={receiptRef}>
        <span className="success-icon">
          <Check />
        </span>
        <p className="form-eyebrow">Aspirasi tersimpan</p>
        {uploadMessage && <p role="status">{uploadMessage}</p>}
        <h2>Simpan dua kode ini</h2>
        <p>
          Aspirasi Anda sudah kami terima. Anda memerlukan kedua kode ini untuk
          melihat perkembangannya, dan kami hanya menampilkannya sekali.
        </p>
        <div className="credential-box">
          <small>Nomor tiket</small>
          <strong>{receipt.ticket}</strong>
          <small>Kode pelacakan</small>
          <strong>{receipt.secret}</strong>
        </div>
        <div className="receipt-actions">
          <button
            className="native-button"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              } catch {
                setUploadMessage(
                  'Kode belum tersalin otomatis. Gunakan Unduh bukti atau salin kode secara manual.',
                );
              }
            }}
          >
            <Copy /> {copied ? 'Tersalin' : 'Salin kedua kode'}
          </button>
          <button
            className="native-button outline"
            type="button"
            onClick={() => {
              const blob = new Blob([text], { type: 'text/plain' });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = `${receipt.ticket}.txt`;
              anchor.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download /> Unduh bukti
          </button>
          <button
            className="native-button outline"
            type="button"
            onClick={() => {
              setReceipt(null);
              setCopied(false);
              setUploadMessage('');
              setAnonymous(false);
              setBodyLength(0);
              setHasEmail(false);
            }}
          >
            Kirim aspirasi lain
          </button>
        </div>
        <DevicePush receipt={receipt} />
        <div className="privacy-callout">
          <LockKeyhole size={18} />
          <span>
            Jangan bagikan kode pelacakan. DPM tidak pernah memintanya.
          </span>
        </div>
      </section>
    );
  }

  return (
    <form
      className="ddas-form"
      onChange={() => setDirty(true)}
      onSubmit={async (event) => {
        event.preventDefault();
        setError('');
        setPending(true);
        const form = event.currentTarget;
        const data = new FormData(form);
        try {
          const selectedFiles = Array.from(
            (form.elements.namedItem('attachments') as HTMLInputElement)
              ?.files ?? [],
          );
          if (
            selectedFiles.length > 8 ||
            selectedFiles.some((f) => f.size > 25_000_000)
          )
            throw Error(
              'Lampiran maksimal 8 file, masing-masing 25 MB. Kurangi atau perkecil file, lalu kirim lagi.',
            );
          submissionKey.current ||= crypto.randomUUID();
          const files = selectedFiles.map((file) => ({
            name: file.name,
            type: file.type,
            size: file.size,
          }));
          const response = await fetch('/api/ddas/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({
              category: data.get('category'),
              subject: data.get('subject'),
              body: data.get('body'),
              email: data.get('email'),
              whatsapp: data.get('whatsapp'),
              submissionMode: data.get('submissionMode'),
              anonymityReason: data.get('anonymityReason'),
              attachments: files,
              consent: data.get('consent') === 'on',
              notificationOptIn: data.get('notificationOptIn') === 'on',
              website: data.get('website'),
              idempotencyKey: submissionKey.current,
            }),
          });
          const result = (await response.json()) as ApiResult;
          if (!response.ok || !result.ok || !result.data)
            throw new Error(result.message ?? 'Aspirasi belum dapat dikirim.');
          let uploaded = 0;
          const failed: string[] = [];
          for (const file of selectedFiles) {
            try {
              const prepared = await fetch('/api/ddas/attachments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...result.data,
                  name: file.name,
                  type: file.type,
                  size: file.size,
                }),
              });
              const p = (await prepared.json()) as {
                ok: boolean;
                url: string;
                key: string;
              };
              if (!prepared.ok || !p.ok) throw Error('prepare');
              const upload = await fetch(p.url, {
                method: 'POST',
                headers: {
                  apikey: p.key,
                  Authorization: `Bearer ${p.key}`,
                  'Content-Type': file.type || 'application/octet-stream',
                  'x-upsert': 'false',
                },
                body: file,
              });
              if (!upload.ok) throw Error('upload');
              uploaded++;
            } catch {
              failed.push(file.name);
            }
          }
          setUploadMessage(
            failed.length
              ? `Aspirasi tersimpan, tetapi ${failed.length} lampiran gagal diunggah: ${failed.join(', ')}. Simpan bukti pengiriman dan hubungi DPM untuk mengirim ulang berkas.`
              : uploaded
                ? `${uploaded} lampiran terunggah.`
                : '',
          );
          submissionKey.current = '';
          setDirty(false);
          setReceipt(result.data);
          window.dispatchEvent(
            new CustomEvent('ddas:submitted', { detail: result.data }),
          );
        } catch (reason) {
          setError(
            reason instanceof TypeError || reason instanceof SyntaxError
              ? 'Koneksi ke layanan terputus. Isian Anda masih ada, coba kirim lagi.'
              : reason instanceof Error
                ? reason.message
                : 'Aspirasi belum dapat dikirim.',
          );
        } finally {
          setPending(false);
        }
      }}
    >
      {error && (
        <div className="form-error-summary" role="alert" ref={errorRef}>
          <b>Aspirasi belum terkirim</b>
          <span>{error}</span>
        </div>
      )}
      <div className="form-section">
        <h2>Apa yang ingin Anda sampaikan?</h2>
        <label htmlFor="category">Kategori</label>
        <select id="category" name="category" required defaultValue="">
          <option value="" disabled>
            Pilih kategori
          </option>
          {ddasCategories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <label htmlFor="subject">Judul singkat</label>
        <input
          id="subject"
          name="subject"
          required
          minLength={8}
          maxLength={180}
          placeholder="Contoh: Akses ruang belajar pada sore hari"
          aria-describedby="subject-help"
        />
        <p className="form-help" id="subject-help">
          Minimal 8 huruf.
        </p>
        <label htmlFor="body">Ceritakan aspirasi Anda</label>
        <textarea
          id="body"
          name="body"
          required
          minLength={20}
          maxLength={12000}
          rows={7}
          placeholder="Apa yang terjadi, siapa yang terdampak, dan apa yang Anda harapkan?"
          aria-describedby="body-help"
          onChange={(event) => setBodyLength(event.target.value.trim().length)}
        />
        <p className="form-help" id="body-help">
          {bodyLength < 20
            ? `Minimal 20 huruf, kurang ${20 - bodyLength} lagi.`
            : `${bodyLength.toLocaleString('id-ID')} dari 12.000 huruf.`}
        </p>
        <fieldset className="v5-anonymity">
          <legend>Kirim sebagai</legend>
          <label>
            <input
              type="radio"
              name="submissionMode"
              value="named"
              checked={!anonymous}
              onChange={() => setAnonymous(false)}
            />{' '}
            Bersedia dihubungi
          </label>
          <label>
            <input
              type="radio"
              name="submissionMode"
              value="anonymous"
              checked={anonymous}
              onChange={() => setAnonymous(true)}
            />{' '}
            Anonim
          </label>
          <p>
            {anonymous
              ? 'Kosongkan kontak di bawah. Perkembangan aspirasi tetap bisa dilihat dengan nomor tiket dan kode pelacakan.'
              : 'Isi email atau WhatsApp di bawah supaya DPM bisa menanyakan detail tambahan.'}
          </p>
        </fieldset>
        {anonymous && (
          <>
            <label htmlFor="anonymityReason">
              Alasan memilih anonim (opsional)
            </label>
            <textarea
              id="anonymityReason"
              name="anonymityReason"
              rows={3}
              maxLength={1000}
              placeholder="Contoh: khawatir memengaruhi nilai"
            />
          </>
        )}
        <label htmlFor="attachments">Lampiran pendukung (opsional)</label>
        <input
          id="attachments"
          name="attachments"
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
        />
        <p className="form-help">
          Foto, video, audio, atau dokumen. Maksimal 8 file, masing-masing 25
          MB.
        </p>
      </div>
      <div className="form-section">
        <h2>Perlu kami hubungi?</h2>
        <p className="form-help">
          Boleh dikosongkan. Kontak disimpan terenkripsi dan tidak pernah tampil
          di halaman publik.
        </p>
        <label htmlFor="email">Email (opsional)</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          onChange={(event) => setHasEmail(Boolean(event.target.value.trim()))}
          placeholder="nama@student.unima.ac.id"
        />
        <label htmlFor="whatsapp">Nomor WhatsApp (opsional)</label>
        <input
          id="whatsapp"
          name="whatsapp"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          maxLength={30}
          placeholder="Contoh: +62 812 3456 7890"
        />
        {emailUpdates && hasEmail && (
          <label className="consent-row compact">
            <input type="checkbox" name="notificationOptIn" />
            <span>
              Kirim email saat aspirasi diterima dan setiap ada kabar baru.
            </span>
          </label>
        )}
      </div>
      <div className="honeypot" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent-row">
        <input type="checkbox" name="consent" required />
        <span>
          Saya setuju data ini dipakai untuk menangani aspirasi saya, dan paham
          bahwa layanan ini bukan untuk keadaan darurat.
        </span>
      </label>
      <button
        className="submit-ddas native-button"
        type="submit"
        disabled={pending}
      >
        <Send /> {pending ? 'Mengirim…' : 'Kirim aspirasi'}
      </button>
      <p className="submit-note">
        <LockKeyhole size={14} /> Setelah terkirim, Anda mendapat nomor tiket
        dan kode untuk melacaknya.
      </p>
    </form>
  );
}
