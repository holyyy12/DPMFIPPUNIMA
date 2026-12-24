'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** One row of logos that moves sideways by swipe, mouse drag or arrow. */
export function LogoRow({ children }: { children: React.ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moved: false, x: 0, left: 0 });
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
  const release = () => {
    drag.current.active = false;
    list.current?.removeAttribute('data-dragging');
  };

  return (
    <div
      className="r-logo-row"
      data-before={more.before || undefined}
      data-after={more.after || undefined}
    >
      <div
        className="r-ormawa-list"
        ref={list}
        onPointerDown={(event) => {
          // Touch already scrolls by itself; only the mouse needs help.
          drag.current = {
            active: event.pointerType === 'mouse' && event.button === 0,
            moved: false,
            x: event.clientX,
            left: event.currentTarget.scrollLeft,
          };
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          if (!state.active) return;
          const distance = event.clientX - state.x;
          if (!state.moved) {
            if (Math.abs(distance) < 6) return;
            state.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.currentTarget.setAttribute('data-dragging', '');
          }
          event.currentTarget.scrollLeft = state.left - distance;
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          // Letting go after a drag must not open the logo under the mouse.
          // The keyboard sends detail 0 and always opens it.
          if (!drag.current.moved || event.detail === 0) return;
          drag.current.moved = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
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
