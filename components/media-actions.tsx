'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import { PdfPreview } from './pdf-preview';
import type { ContentMedia } from '@/lib/content-media';
import { mediaDownloadUrl, mediaKind, safeMediaUrl } from '@/lib/media-access';

// Pass `files` when one entry holds several files; the reader picks one inside.
export function MediaActions({
  media: first,
  files = [first],
  title,
  label = 'Dokumen',
}: {
  media: ContentMedia;
  files?: ContentMedia[];
  title?: string;
  label?: string;
}) {
  const [index, setIndex] = useState(0);
  const media = files[index] ?? first;
  const several = files.length > 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const url = safeMediaUrl(media.url);
  const kind = mediaKind(media);
  useEffect(() => {
    setError('');
    setText('');
    if (!open || kind !== 'text') return;
    let disposed = false;
    setText('Memuat dokumen…');
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.text();
      })
      .then((value) => {
        if (!disposed) setText(value.slice(0, 500000));
      })
      .catch(() => {
        if (disposed) return;
        setText('');
        setError('Pratinjau gagal dimuat. Anda masih bisa mengunduh filenya.');
      });
    return () => {
      disposed = true;
    };
  }, [open, kind, url]);
  function preview() {
    setOpen(true);
    dialog.current?.showModal();
  }
  async function download(event: React.MouseEvent<HTMLAnchorElement>) {
    const target = mediaDownloadUrl(media);
    if (!target || target !== url || url.startsWith('/')) return;
    // External servers may not honor download; use a CORS-authorized blob.
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = media.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      setError('File ini tidak bisa diunduh langsung. Buka pratinjaunya.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="media-access">
      <div className="media-access-buttons">
        <button type="button" disabled={!url} onClick={preview}>
          <Eye /> {several ? `Lihat ${files.length} berkas` : 'Lihat'}
        </button>
        {url && !several && (
          <a
            href={mediaDownloadUrl(media)}
            download={media.name}
            onClick={(event) => {
              if (busy) event.preventDefault();
              else void download(event);
            }}
            aria-disabled={busy}
          >
            <Download /> {busy ? 'Mengunduh…' : 'Unduh'}
          </a>
        )}
      </div>
      {error && !open && <small role="alert">{error}</small>}
      <dialog
        ref={dialog}
        className="media-preview-dialog"
        onClose={() => {
          setOpen(false);
          setIndex(0);
        }}
        onClick={(event) => {
          // A click on the dimmed area around the dialog closes it.
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="media-preview-header">
          <img src="/dpm-crest.png" alt="" />
          <div>
            <small>{label}</small>
            <h2>{title ?? media.name}</h2>
          </div>
          <a
            href={mediaDownloadUrl(media)}
            download={media.name}
            aria-disabled={busy}
            onClick={(event) => {
              if (busy) event.preventDefault();
              else void download(event);
            }}
          >
            <Download /> <span>{busy ? 'Mengunduh…' : 'Unduh'}</span>
          </a>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Tutup pratinjau"
          >
            <X />
          </button>
        </div>
        {several && (
          <label className="media-preview-files">
            <span>Berkas</span>
            <select
              value={index}
              onChange={(event) => setIndex(Number(event.target.value))}
            >
              {files.map((file, position) => (
                <option key={file.url + position} value={position}>
                  {position + 1}. {file.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {open && (
          <div className="media-preview-content" data-kind={kind}>
            {kind === 'image' ? (
              <img src={url} alt={media.name} />
            ) : kind === 'video' ? (
              <video
                src={url}
                controls
                autoPlay={false}
                onError={() =>
                  setError(
                    'Browser ini tidak bisa memutar videonya. Unduh untuk menontonnya.',
                  )
                }
              />
            ) : kind === 'audio' ? (
              <audio src={url} controls />
            ) : kind === 'pdf' ? (
              <PdfPreview url={url} name={media.name} />
            ) : kind === 'office' && /^https?:/.test(url) ? (
              <>
                <p>Dokumen ini dibuka lewat Microsoft Office Viewer.</p>
                <iframe
                  src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`}
                  title={`Pratinjau ${media.name}`}
                  referrerPolicy="no-referrer"
                />
              </>
            ) : kind === 'text' ? (
              <pre>{text}</pre>
            ) : (
              <p>
                Browser tidak bisa menampilkan jenis file ini. Unduh untuk
                membukanya di perangkat Anda.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </dialog>
    </div>
  );
}
