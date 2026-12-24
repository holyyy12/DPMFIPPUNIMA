'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMouseDrag } from './use-mouse-drag';

/** One row of logos that moves sideways by swipe, mouse drag or arrow. */
export function LogoRow({ children }: { children: React.ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const drag = useMouseDrag();
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => {
      const before = element.scrollLeft > 4;
      const after =
        element.scrollLeft + element.clientWidth < element.scrollWidth - 4;
      setMore((now) =>
        now.before === before && now.after === after ? now : { before, after },
      );
    };
    measure();
    element.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      element.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [children]);

  const move = (direction: 1 | -1) => {
    const element = list.current;
    if (!element) return;
    element.scrollBy({
      left: direction * element.clientWidth * 0.7,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  };
  return (
    <div
      className="r-logo-row"
      data-before={more.before || undefined}
      data-after={more.after || undefined}
    >
      <div className="r-ormawa-list" ref={list} {...drag}>
        {children}
      </div>
      {more.before && (
        <button
          type="button"
          className="before"
          onClick={() => move(-1)}
          aria-label="Geser ke logo sebelumnya"
        >
          <ChevronLeft />
        </button>
      )}
      {more.after && (
        <button
          type="button"
          className="after"
          onClick={() => move(1)}
          aria-label="Geser ke logo berikutnya"
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
