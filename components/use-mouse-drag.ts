'use client';
import { useRef } from 'react';

type Release = (element: HTMLElement, distance: number) => void;

/**
 * Lets the mouse pull a sideways scroll area. Touch already does that by
 * itself. While pulling, the element carries `data-dragging`; with `onRelease`
 * the caller decides where it settles and removes the mark.
 */
export function useMouseDrag(onRelease?: Release) {
  const drag = useRef({ active: false, moved: false, x: 0, left: 0 });

  const release = (event: React.PointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state.active) return;
    state.active = false;
    if (!state.moved) return;
    if (onRelease) onRelease(event.currentTarget, event.clientX - state.x);
    else event.currentTarget.removeAttribute('data-dragging');
  };

  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      drag.current = {
        active: event.pointerType === 'mouse' && event.button === 0,
        moved: false,
        x: event.clientX,
        left: event.currentTarget.scrollLeft,
      };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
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
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onDragStart: (event: React.DragEvent<HTMLElement>) =>
      event.preventDefault(),
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      // Letting go after a pull must not count as a click on what lies under
      // the mouse. The keyboard sends detail 0 and always goes through.
      if (!drag.current.moved || event.detail === 0) return;
      drag.current.moved = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
