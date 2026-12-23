'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
// The legacy build also runs on phones whose browser is a few years old.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

// Copied from pdfjs-dist by vite.config.ts. Without these files scans (CCITT,
// JBIG2, JPEG 2000) come out blank and fonts left out of the PDF go missing.
const assets = '/pdfjs/';
const zoomSteps = [1, 1.5, 2, 3];
// Above this many pixels iPhones give back an empty canvas.
const maxPixels = 16_000_000;

export function PdfPreview({ url, name }: { url: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(0);
  const [width, setWidth] = useState(0);
  const [progress, setProgress] = useState(0);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let task:
      | ReturnType<(typeof import('pdfjs-dist'))['getDocument']>
      | undefined;
    setPdf(null);
    setPage(1);
    setZoom(0);
    setProgress(0);
    setShown(false);
    setError('');
    void import('pdfjs-dist/legacy/build/pdf.mjs')
      .then(async (library) => {
        if (disposed) return;
        library.GlobalWorkerOptions.workerSrc = workerUrl;
        task = library.getDocument({
          url,
          cMapUrl: `${assets}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${assets}standard_fonts/`,
          wasmUrl: `${assets}wasm/`,
          iccUrl: `${assets}iccs/`,
        });
        task.onPassword = () => {
          if (!disposed)
            setError(
              'PDF ini memakai kata sandi. Unduh, lalu buka dengan aplikasi PDF Anda.',
            );
        };
        task.onProgress = ({
          loaded,
          total,
        }: {
          loaded: number;
          total: number;
        }) => {
          if (!disposed && total)
            setProgress(Math.min(100, Math.round((loaded / total) * 100)));
        };
        const document = await task.promise;
        if (!disposed) setPdf(document);
      })
      .catch(() => {
        if (!disposed)
          setError(
            'PDF gagal dimuat. Periksa koneksi Anda atau unduh filenya.',
          );
      });
    return () => {
      disposed = true;
      void task?.destroy();
    };
  }, [url, attempt]);

  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [error]);

  const cssWidth = Math.floor(width * zoomSteps[zoom]);
  useEffect(() => {
    if (!pdf || !cssWidth) return;
    let disposed = false;
    let render:
      | ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']>
      | undefined;
    void pdf
      .getPage(page)
      .then(async (documentPage) => {
        if (disposed) return;
        const base = documentPage.getViewport({ scale: 1 });
        const wanted = (cssWidth / base.width) * (window.devicePixelRatio || 1);
        const largest = Math.sqrt(maxPixels / (base.width * base.height));
        const viewport = documentPage.getViewport({
          scale: Math.min(wanted, largest),
        });
        // Draw aside first, so the current page stays until the next is ready.
        const draft = document.createElement('canvas');
        draft.width = Math.floor(viewport.width);
        draft.height = Math.floor(viewport.height);
        render = documentPage.render({ canvas: draft, viewport });
        await render.promise;
        if (disposed || !canvas.current) return;
        canvas.current.width = draft.width;
        canvas.current.height = draft.height;
        canvas.current.style.width = `${cssWidth}px`;
        canvas.current.getContext('2d')?.drawImage(draft, 0, 0);
        draft.width = 0;
        setShown(true);
      })
      .catch(() => {
        if (!disposed)
          setError('Halaman PDF gagal ditampilkan. Coba unduh filenya.');
      });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [pdf, page, cssWidth]);

  const total = pdf?.numPages ?? 0;
  // How far the paper plane has flown along the route: first page 0, last 1.
  const travelled = total > 1 ? (page - 1) / (total - 1) : 0;
  function go(next: number) {
    if (next < 1 || next > total) return;
    setPage(next);
    stage.current?.scrollTo({ top: 0, left: 0 });
  }

  if (error)
    return (
      <div className="pdf-preview-error">
        <p role="alert">{error}</p>
        <button type="button" onClick={() => setAttempt(attempt + 1)}>
          Coba lagi
        </button>
      </div>
    );
  return (
    <div className="pdf-preview">
      <div
        ref={stage}
        className="pdf-preview-stage"
        // Lets keyboard users scroll the page with the arrow keys.
        tabIndex={0}
        role="region"
        aria-label={`Isi ${name}`}
      >
        {!shown && (
          <p role="status">
            Memuat PDF{progress > 0 && progress < 100 ? ` ${progress}%` : '…'}
          </p>
        )}
        <canvas
          ref={canvas}
          aria-label={`${name}, halaman ${page}`}
          role="img"
          hidden={!shown}
        />
      </div>
      <div className="pdf-preview-bar">
        {total > 1 && (
          <div className="pdf-preview-route" aria-hidden="true">
            <i style={{ transform: `scaleX(${travelled})` }} />
            <span style={{ transform: `translateX(${travelled * 100}%)` }}>
              <svg viewBox="-16 -14 40 28">
                <path d="M22 0L-15 -13L-7 0Z" />
                <path d="M22 0L-7 0L-15 13Z" />
              </svg>
            </span>
          </div>
        )}
        <div>
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            disabled={page <= 1}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <label>
            <span>Halaman</span>
            <select
              aria-label="Pilih halaman"
              value={page}
              disabled={total < 2}
              onChange={(event) => go(Number(event.target.value))}
            >
              {Array.from({ length: total || 1 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1} / {total || '…'}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label="Halaman berikutnya"
            disabled={page >= total}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div>
          <button
            type="button"
            aria-label="Perkecil"
            disabled={!shown || zoom === 0}
            onClick={() => setZoom(zoom - 1)}
          >
            <ZoomOut />
          </button>
          <span className="pdf-preview-zoom">{zoomSteps[zoom] * 100}%</span>
          <button
            type="button"
            aria-label="Perbesar"
            disabled={!shown || zoom === zoomSteps.length - 1}
            onClick={() => setZoom(zoom + 1)}
          >
            <ZoomIn />
          </button>
        </div>
      </div>
    </div>
  );
}
