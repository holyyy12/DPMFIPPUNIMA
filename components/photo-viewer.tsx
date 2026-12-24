'use client';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMouseDrag } from './use-mouse-drag';

export type Photo = { url: string; alt: string; caption: string };

const smooth = (): ScrollBehavior =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

/** Full-screen photos, one per screen, moved by swipe, mouse, keys or arrows. */
export function PhotoViewer({
  photos,
  start,
  title,
  onClose,
}: {
  photos: Photo[];
  start: number;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(start);
  const several = photos.length > 1;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const area = track.current;
    area?.scrollTo({ left: start * area.clientWidth, behavior: 'instant' });
    return () => element.close();
  }, [start]);

  // Keeps the small picture of the current photo in view.
  useEffect(() => {
    const area = strip.current;
    const thumb = area?.children[current] as HTMLElement | undefined;
    if (!area || !thumb) return;
    area.scrollTo({
      left: thumb.offsetLeft - (area.clientWidth - thumb.clientWidth) / 2,
      behavior: smooth(),
    });
  }, [current]);

  const go = (index: number) => {
    const area = track.current;
    if (!area) return;
    const target = Math.min(photos.length - 1, Math.max(0, index));
    area.scrollTo({ left: target * area.clientWidth, behavior: smooth() });
  };

  const drag = useMouseDrag((area, distance) => {
    const width = area.clientWidth;
    const from = Math.round((area.scrollLeft + distance) / width);
    go(Math.abs(distance) > width * 0.12 ? from - Math.sign(distance) : from);
    // Snapping waits until the photo has settled, or it would jump there.
    const settle = () => area.removeAttribute('data-dragging');
    area.addEventListener('scrollend', settle, { once: true });
    setTimeout(settle, 700);
  });

  return (
    <dialog
      ref={dialog}
      className="r-viewer"
      aria-label={`Foto: ${title}`}
      onClose={onClose}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        go(current + step);
      }}
    >
      <header>
        <p>
          {several && (
            <span aria-live="polite">
              {current + 1} / {photos.length}
            </span>
          )}
          <b>{title}</b>
        </p>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Tutup foto"
        >
          <X />
        </button>
      </header>
      <div className="r-viewer-stage">
        <div
          ref={track}
          className="r-viewer-track"
          {...drag}
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            if (clientWidth) setCurrent(Math.round(scrollLeft / clientWidth));
          }}
        >
          {photos.map((photo, index) => (
            <figure
              key={`${photo.url}-${index}`}
              aria-hidden={index !== current || undefined}
              onClick={(event) => {
                // The dark area around a photo closes the viewer.
                if (event.target === event.currentTarget)
                  dialog.current?.close();
              }}
            >
              <img
                src={photo.url}
                alt={photo.alt}
                loading={Math.abs(index - current) < 2 ? 'eager' : 'lazy'}
                data-first={index === start || undefined}
              />
              {photo.caption && <figcaption>{photo.caption}</figcaption>}
            </figure>
          ))}
        </div>
        {several && (
          <>
            <button
              type="button"
              className="before"
              disabled={current === 0}
              onClick={() => go(current - 1)}
              aria-label="Foto sebelumnya"
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              className="after"
              disabled={current === photos.length - 1}
              onClick={() => go(current + 1)}
              aria-label="Foto berikutnya"
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {several && (
        <div className="r-viewer-strip" ref={strip}>
          {photos.map((photo, index) => (
            <button
              type="button"
              key={`${photo.url}-${index}`}
              aria-current={index === current || undefined}
              aria-label={`Foto ${index + 1}`}
              onClick={() => go(index)}
            >
              <img src={photo.url} alt="" />
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}
