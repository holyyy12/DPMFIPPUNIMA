'use client';

import { useEffect, useRef, useState } from 'react';
import type { PublicPortalSnapshot } from '@/lib/public-portal';
import { CountUp } from './motion';

const REDUCED = '(prefers-reduced-motion: reduce)';
const PIVOT = { x: 320, y: 92 };
const ARM = 214;
const MAX_TILT = 13;
const MAX_SHEETS = 9;

const tiltFor = (left: number, right: number) =>
  left + right ? (MAX_TILT * (right - left)) / (left + right) : 0;

/** Where a sheet rests: three to a layer, a little untidy like a real pile. */
const sheetAt = (index: number) => ({
  x: ((index % 3) - 1) * 30 + (Math.floor(index / 3) % 2) * 9,
  y: 124 - Math.floor(index / 3) * 13,
  turn: [-9, 4, 11, 6, -5, 8, -7, 10, -3][index % 9],
});

function Pan({ sheets }: { sheets: number }) {
  return (
    <>
      <path className="m-scale-cord" d="M0 0L-78 126M0 0L78 126M0 0V126" />
      {Array.from({ length: sheets }, (_, index) => {
        const { x, y, turn } = sheetAt(index);
        return (
          <g key={index} transform={`translate(${x} ${y}) rotate(${turn})`}>
            <g className="m-scale-sheet">
              <rect x="-23" y="-30" width="46" height="32" rx="3" />
              <path d="M-15 -21H11M-15 -14H15M-15 -7H3" />
            </g>
          </g>
        );
      })}
      <path
        className="m-scale-pan"
        d="M-92 124H92C84 158 48 172 0 172S-84 158 -92 124Z"
      />
      <circle className="m-scale-knob" r="9" />
      {/* Generous target: the pans can be nudged. */}
      <rect x="-96" y="0" width="192" height="180" fill="transparent" />
    </>
  );
}

/**
 * A balance that weighs aspirations. Sheets drop in one by one and every
 * landing pushes the beam, which then settles like a real one. It only runs
 * while it is moving and on screen.
 */
export function ScaleFigure({ left, right }: { left: number; right: number }) {
  const figure = useRef<SVGSVGElement>(null);
  const beam = useRef<SVGGElement>(null);
  const pans = useRef<Array<SVGGElement | null>>([]);
  const push = useRef<(force: number) => void>(() => undefined);
  const target = useRef(0);
  const [sheets, setSheets] = useState([0, 0]);

  useEffect(() => {
    const reduced = window.matchMedia(REDUCED);
    let angle = target.current;
    let speed = 0;
    const swing = [0, 0];
    const swingSpeed = [0, 0];
    let frame = 0;
    let last = 0;

    const paint = () => {
      const turn = (angle * Math.PI) / 180;
      beam.current?.setAttribute(
        'transform',
        `translate(${PIVOT.x} ${PIVOT.y}) rotate(${angle})`,
      );
      [-1, 1].forEach((side, index) => {
        const x = PIVOT.x + side * ARM * Math.cos(turn);
        const y = PIVOT.y + side * ARM * Math.sin(turn);
        pans.current[index]?.setAttribute(
          'transform',
          `translate(${x} ${y}) rotate(${swing[index]})`,
        );
      });
    };
    const step = (dt: number) => {
      const pull = -22 * (angle - target.current) - 2.3 * speed;
      speed += pull * dt;
      angle += speed * dt;
      for (const index of [0, 1]) {
        swingSpeed[index] +=
          (-34 * swing[index] - 1.7 * swingSpeed[index] - pull * 0.55) * dt;
        swing[index] += swingSpeed[index] * dt;
      }
    };
    const tick = (now: number) => {
      const elapsed = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      step(elapsed / 2);
      step(elapsed / 2);
      const still =
        Math.abs(angle - target.current) < 0.03 &&
        [speed, ...swing, ...swingSpeed].every((v) => Math.abs(v) < 0.06);
      if (still) angle = target.current;
      paint();
      frame = still ? 0 : requestAnimationFrame(tick);
      if (still) last = 0;
    };
    push.current = (force) => {
      if (reduced.matches) {
        angle = target.current;
        paint();
        return;
      }
      speed += force;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const element = figure.current;
    if (!element) return;
    const goal = [Math.min(left, MAX_SHEETS), Math.min(right, MAX_SHEETS)];
    const timers: number[] = [];
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (window.matchMedia(REDUCED).matches) {
          target.current = tiltFor(left, right);
          setSheets(goal);
          push.current(0);
          return;
        }
        // Empty or not, the balance shows that it is alive.
        if (!left && !right) push.current(26);
        const turns = Math.max(...goal);
        for (let i = 0; i < turns; i++)
          for (const side of [0, 1]) {
            if (i >= goal[side]) continue;
            const at = i * 210 + side * 105;
            timers.push(
              window.setTimeout(
                () =>
                  setSheets((now) =>
                    now.map((n, index) =>
                      index === side ? Math.max(n, i + 1) : n,
                    ),
                  ),
                at,
              ),
              window.setTimeout(() => {
                const done = (i + 1) / turns;
                target.current = tiltFor(left, right) * done;
                push.current(side ? 14 : -14);
              }, at + 380),
            );
          }
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [left, right]);

  return (
    <svg
      className="m-scale"
      viewBox="0 0 640 452"
      ref={figure}
      aria-hidden="true"
      focusable="false"
    >
      {/* Stand: a column on the open book from the DPM crest. */}
      <path
        className="m-scale-book"
        d="M320 438L196 420L172 372L262 386L320 412L378 386L468 372L444 420Z"
      />
      <path className="m-scale-post" d="M312 92H328L334 392H306Z" />
      <path
        className="m-scale-page"
        d="M320 400L236 368L212 330L290 348L320 378L350 348L428 330L404 368Z"
      />
      <g ref={beam} transform={`translate(${PIVOT.x} ${PIVOT.y})`}>
        <path
          className="m-scale-beam"
          d="M-222 -4C-150 -30 -70 -6 0 -22C70 -6 150 -30 222 -4V6C150 -12 72 12 0 14C-72 12 -150 -12 -222 6Z"
        />
        <path className="m-scale-beam" d="M-7 -20L0 -58L7 -20Z" />
      </g>
      {[0, 1].map((side) => (
        <g
          key={side}
          ref={(element) => {
            pans.current[side] = element;
          }}
          transform={`translate(${PIVOT.x + (side ? ARM : -ARM)} ${PIVOT.y})`}
          onPointerEnter={() => push.current(side ? 16 : -16)}
          onPointerDown={() => push.current(side ? 42 : -42)}
        >
          <Pan sheets={sheets[side]} />
        </g>
      ))}
      <circle className="m-scale-hub" cx={PIVOT.x} cy={PIVOT.y - 4} r="13" />
    </svg>
  );
}

export function AspirationScale({
  ddas,
}: {
  ddas: PublicPortalSnapshot['ddas'];
}) {
  const open = ddas.inProgress + ddas.followedUp;
  return (
    <section className="m-weigh" aria-labelledby="weigh-title">
      <div className="v5-shell">
        <div>
          <h2 id="weigh-title">Timbangan aspirasi</h2>
          <p>
            {open + ddas.completed
              ? 'Kiri untuk aspirasi yang masih ditangani, kanan untuk yang sudah selesai. Makin banyak yang selesai, makin berat sisi kanan.'
              : 'Belum ada aspirasi di timbangan. Lembar pertama muncul di sisi kiri setelah ada yang mengirim.'}
          </p>
          <dl>
            <div>
              <dt>masih ditangani</dt>
              <dd>
                <CountUp value={open} />
              </dd>
            </div>
            <div>
              <dt>selesai</dt>
              <dd>
                <CountUp value={ddas.completed} />
              </dd>
            </div>
          </dl>
        </div>
        <ScaleFigure left={open} right={ddas.completed} />
      </div>
    </section>
  );
}
