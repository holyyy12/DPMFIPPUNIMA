'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

const REDUCED = '(prefers-reduced-motion: reduce)';
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

type Reveal = {
  selector: string;
  from: Keyframe;
  to: Keyframe;
  duration: number;
  delay?: number;
  /** Watch the parent: a clipped element is not a reliable scroll target. */
  watchParent?: boolean;
};

const clipped = 'inset(0 100% 0 0 round 99px)';
const unclipped = 'inset(0 0 0 0 round 99px)';

// The shield of the DPM crest and a rectangle with the same twelve points, so
// a photo can open from one into the other.
const shield =
  'polygon(50% 0%, 70% 9%, 92% 12%, 92% 46%, 87% 66%, 74% 84%, 50% 100%, 26% 84%, 13% 66%, 8% 46%, 8% 12%, 30% 9%)';
const frame =
  'polygon(50% 0%, 75% 0%, 100% 0%, 100% 50%, 100% 75%, 100% 100%, 50% 100%, 0% 100%, 0% 75%, 0% 50%, 0% 0%, 25% 0%)';

const reveals: Reveal[] = [
  {
    selector: [
      '.r-photo',
      '.r-mosaic button > img',
      '.v5-program-media',
      '.r-leaders > article > img',
      '.v4-article-image',
    ].join(),
    from: { clipPath: shield },
    to: { clipPath: frame },
    duration: 1100,
    delay: 220,
    watchParent: true,
  },
  {
    selector: [
      '.r-lead',
      '.r-survey',
      '.v4-pub-grid > article',
      '.v5-program-grid > article',
      '.v5-study-cards > article',
      '.v5-news-grid > a',
      '.v5-ormawa-grid > article',
      '.v5-survey-grid > article',
      '.v6-org-people > article',
      '.directory-grid > article',
      '.v5-program-detail-grid > *',
      '.content-media-gallery > figure',
      '.v5-about-ormawa',
    ].join(),
    from: { opacity: 0, transform: 'translateY(44px)' },
    to: { opacity: 1, transform: 'none' },
    duration: 850,
  },
  {
    selector: [
      '.v5-trace-list > article',
      '.v5-archive-table > article',
      '.r-news-list > a',
      '.r-studies > a',
      '.r-philosophy dl > div',
      '.v5-ormawa-programs > section',
      '.v5-domain-section > header',
      '.v5-org > header',
      '.v4-article-layout > aside > a',
    ].join(),
    from: { opacity: 0, transform: 'translateX(-28px)' },
    to: { opacity: 1, transform: 'none' },
    duration: 700,
  },
  {
    selector: '.v5-logo-cloud > a',
    from: { opacity: 0, transform: 'scale(0.5)' },
    to: { opacity: 1, transform: 'none' },
    duration: 600,
    delay: 150,
  },
  {
    // All at once: a logo outside the row's edge must be ready when it slides in.
    selector: '.r-ormawa-list > a',
    from: { opacity: 0, transform: 'scale(0.5)' },
    to: { opacity: 1, transform: 'none' },
    duration: 600,
    watchParent: true,
  },
  {
    selector: [
      '.v5-program-grid label em',
      '.v5-program-detail aside > i > em',
      '.v5-survey-grid em',
      '.home-survey-result progress',
    ].join(),
    from: { clipPath: clipped },
    to: { clipPath: unclipped },
    duration: 1300,
    delay: 250,
    watchParent: true,
  },
];

/**
 * Drives scroll reveals and the auto-hiding header for every public page.
 * Elements are only hidden by a running animation, never by CSS, so content
 * stays visible when JavaScript or motion is unavailable.
 */
export function MotionStage() {
  const pathname = usePathname();
  useEffect(() => {
    const reduced = window.matchMedia(REDUCED);
    const seen = new WeakSet<Element>();
    const pending = new Map<
      Element,
      { animation: Animation; delay: number }[]
    >();

    const observer = new IntersectionObserver(
      (entries) => {
        let order = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          const stagger = Math.min(order++, 8) * 80;
          for (const { animation, delay } of pending.get(entry.target) ?? []) {
            animation.effect?.updateTiming({ delay: delay + stagger });
            animation.play();
          }
          pending.delete(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );

    const scan = (root: Document | HTMLElement, firstPaint = false) => {
      if (reduced.matches || window.location.pathname.startsWith('/admin'))
        return;
      // Filtering a list should feel instant, not replay its entrance.
      const filtering = document.activeElement?.matches('input, select');
      for (const reveal of reveals) {
        const found = [...root.querySelectorAll(reveal.selector)];
        if (root instanceof HTMLElement && root.matches(reveal.selector))
          found.unshift(root);
        for (const element of found) {
          if (seen.has(element)) continue;
          seen.add(element);
          if (filtering) continue;
          // Already painted by the server: hiding it now would flash.
          if (
            firstPaint &&
            element.getBoundingClientRect().top < window.innerHeight
          )
            continue;
          const animation = element.animate([reveal.from, reveal.to], {
            duration: reveal.duration,
            easing: EASE,
            fill: 'both',
          });
          animation.pause();
          animation.onfinish = () => animation.cancel();
          const target =
            (reveal.watchParent && element.parentElement) || element;
          const group = pending.get(target) ?? [];
          group.push({ animation, delay: reveal.delay ?? 0 });
          pending.set(target, group);
          observer.observe(target);
        }
      }
    };

    const showEverything = () => {
      for (const group of pending.values())
        for (const { animation } of group) animation.cancel();
      pending.clear();
      observer.disconnect();
    };

    scan(document, true);
    const mutations = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof HTMLElement) scan(node);
      for (const target of pending.keys())
        if (!target.isConnected) {
          observer.unobserve(target);
          pending.delete(target);
        }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    let lastY = window.scrollY;
    const root = document.documentElement;
    root.toggleAttribute('data-scrolled', lastY > 40);
    const onScroll = () => {
      const y = window.scrollY;
      root.toggleAttribute('data-scrolled', y > 40);
      if (Math.abs(y - lastY) < 8) return;
      const header = document.querySelector('.v5-header');
      const busy =
        header?.querySelector('nav.open') || header?.matches(':focus-within');
      root.toggleAttribute(
        'data-header-hidden',
        y > lastY && y > 220 && !busy && !reduced.matches,
      );
      lastY = y;
    };
    const showHeader = (event: FocusEvent) => {
      if ((event.target as Element).closest?.('.v5-header'))
        root.removeAttribute('data-header-hidden');
    };

    // Following a "send" link lets its paper plane take off.
    const onClick = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey)
        return;
      const icon = (event.target as Element)
        .closest?.('a[href^="/ddas"]')
        ?.querySelector('.lucide-send');
      if (icon) launchPlane(icon);
    };

    document.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('beforeprint', showEverything);
    document.addEventListener('focusin', showHeader);
    reduced.addEventListener('change', showEverything);
    return () => {
      showEverything();
      mutations.disconnect();
      root.removeAttribute('data-header-hidden');
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('beforeprint', showEverything);
      document.removeEventListener('focusin', showHeader);
      reduced.removeEventListener('change', showEverything);
    };
  }, []);
  return pathname?.startsWith('/admin') ? null : (
    <i className="m-read" aria-hidden="true" />
  );
}

/** Sends a paper plane from an element out of the top right of the screen. */
export function launchPlane(from: Element) {
  if (window.matchMedia(REDUCED).matches) return;
  const box = from.getBoundingClientRect();
  const x = Math.round(box.left + box.width / 2);
  const y = Math.round(box.top + box.height / 2);
  const width = window.innerWidth;
  const reach = Math.max(260, width - x + 60);
  const path = `M${x} ${y}C${x + reach * 0.3} ${y + 46} ${x + reach * 0.5} ${y - 40} ${x + reach * 0.62} ${y - 130}S${x + reach * 0.86} ${y - 330} ${x + reach} ${y - 400}`;
  const sky = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  sky.setAttribute('class', 'm-sky');
  sky.setAttribute('aria-hidden', 'true');
  sky.innerHTML = `<path class="m-sky-trail" pathLength="1" d="${path}"/><g class="m-sky-plane"><path d="M22 0L-15 -13L-7 0Z"/><path d="M22 0L-7 0L-15 13Z"/></g>`;
  document.body.appendChild(sky);
  const [trail, plane] = sky.children as unknown as SVGElement[];
  plane.style.offsetPath = `path("${path}")`;
  const timing = {
    duration: 1300,
    easing: 'cubic-bezier(0.5, 0, 0.4, 1)',
    fill: 'both',
  } as const;
  trail.animate(
    [
      { strokeDasharray: '0 2', strokeDashoffset: '0' },
      { strokeDasharray: '0.4 2', strokeDashoffset: '-0.2', offset: 0.6 },
      { strokeDasharray: '0 2', strokeDashoffset: '-1' },
    ],
    timing,
  );
  const flight = plane.animate(
    [
      { offsetDistance: '0%', scale: '0.4', opacity: 0 },
      { offsetDistance: '14%', scale: '1', opacity: 1, offset: 0.2 },
      { offsetDistance: '100%', scale: '1.15', opacity: 1 },
    ],
    timing,
  );
  flight.onfinish = () => sky.remove();
  flight.oncancel = () => sky.remove();
}

/** Counts from the last shown number to `value` once it is on screen. */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  const latest = useRef(0);
  useEffect(() => {
    const element = ref.current;
    const from = latest.current;
    if (!element || window.matchMedia(REDUCED).matches) {
      latest.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (from === value) return;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / 1400));
        latest.current = Math.round(from + (value - from) * (1 - (1 - t) ** 4));
        setShown(latest.current);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return (
    <span ref={ref} className="m-count">
      {shown.toLocaleString('id-ID')}
    </span>
  );
}

/** Splits a headline so each word can rise from behind its own baseline. */
export function RisingWords({ text }: { text: string }) {
  return text.split(/\s+/).map((word, index) => (
    <span key={index}>
      <span className="m-word">
        <span style={{ '--i': index } as React.CSSProperties}>{word}</span>
      </span>{' '}
    </span>
  ));
}
