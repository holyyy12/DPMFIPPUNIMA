'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Send } from 'lucide-react';
import type { PublicPortalSnapshot } from '@/lib/public-portal';
import { CountUp } from './motion';

const VIEW = { width: 1200, height: 420 };
const PATH =
  'M30 250C150 250 200 150 330 170C460 190 510 265 640 245C770 225 820 130 950 130';
const PINNED =
  '(min-width: 901px) and (min-height: 680px) and (min-aspect-ratio: 1/1)';
const REDUCED = '(prefers-reduced-motion: reduce)';

const stages = [
  {
    x: 30,
    y: 250,
    key: 'total',
    title: 'Terkirim',
    copy: 'Anda mendapat nomor tiket dan kode pelacakan.',
    unit: 'aspirasi masuk',
  },
  {
    x: 330,
    y: 170,
    key: 'inProgress',
    title: 'Dalam proses',
    copy: 'DPM membaca aspirasi Anda dan menentukan siapa yang menangani.',
    unit: 'sedang diproses',
  },
  {
    x: 640,
    y: 245,
    key: 'followedUp',
    title: 'Ditindaklanjuti',
    copy: 'DPM menindaklanjuti dan menulis kabar yang bisa Anda lacak.',
    unit: 'sedang ditindaklanjuti',
  },
  {
    x: 950,
    y: 130,
    key: 'completed',
    title: 'Selesai',
    copy: 'DPM mencatat hasilnya, lalu Anda menilai apakah itu membantu.',
    unit: 'telah selesai',
  },
] as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function AspirationJourney({
  ddas,
  ready,
}: {
  ddas: PublicPortalSnapshot['ddas'];
  ready: boolean;
}) {
  const section = useRef<HTMLElement>(null);
  const path = useRef<SVGPathElement>(null);
  const plane = useRef<SVGGElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [reached, setReached] = useState<number>(stages.length);

  useEffect(() => {
    const root = section.current;
    const line = path.current;
    const glider = plane.current;
    const steps = list.current;
    if (!root || !line || !glider || !steps) return;
    const pinned = window.matchMedia(PINNED);
    const reduced = window.matchMedia(REDUCED);
    const length = line.getTotalLength();
    let frame = 0;
    let current = -1;

    const target = () => {
      if (reduced.matches) return 1;
      const view = window.innerHeight;
      if (pinned.matches) {
        const box = root.getBoundingClientRect();
        // Land a little early so the finished route can be read before release.
        return clamp(-box.top / ((box.height - view) * 0.88));
      }
      // On wide screens the stages float, so the drawing gives the height.
      const box = (
        window.innerWidth > 900 ? (steps.parentElement ?? steps) : steps
      ).getBoundingClientRect();
      return clamp((view * 0.65 - box.top) / box.height);
    };

    const paint = (progress: number) => {
      root.style.setProperty('--p', String(progress));
      const at = line.getPointAtLength(progress * length);
      const before = line.getPointAtLength(Math.max(0, progress * length - 2));
      const after = line.getPointAtLength(progress * length + 2);
      const angle =
        (Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI;
      glider.setAttribute(
        'transform',
        `translate(${at.x} ${at.y}) rotate(${angle + 45})`,
      );
      if (window.innerWidth > 900)
        setReached(stages.filter((stage) => at.x >= stage.x - 4).length);
      else {
        const box = steps.getBoundingClientRect();
        const tip = box.top + progress * box.height;
        setReached(
          [...steps.children].filter(
            (step) => step.getBoundingClientRect().top <= tip,
          ).length,
        );
      }
    };

    const tick = () => {
      const goal = target();
      current =
        current < 0 || reduced.matches || Math.abs(goal - current) < 0.0005
          ? goal
          : current + (goal - current) * 0.14;
      paint(current);
      frame = current === goal ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    tick();
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    reduced.addEventListener('change', wake);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', wake);
      reduced.removeEventListener('change', wake);
    };
  }, []);

  return (
    <section
      className="m-journey"
      ref={section}
      aria-labelledby="journey-title"
    >
      <div className="m-journey-stage">
        <div className="v5-shell">
          <header>
            <h2 id="journey-title">Perjalanan aspirasi Anda</h2>
            <div className="m-journey-actions">
              <Link href="/ddas">
                <Send /> Kirim aspirasi
              </Link>
              <Link href="/ddas#lacak-aspirasi">
                Lacak aspirasi <ArrowRight />
              </Link>
            </div>
          </header>
          <div className="m-route">
            <svg
              viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
              aria-hidden="true"
              focusable="false"
            >
              <path className="m-route-base" d={PATH} />
              <path
                className="m-route-line"
                d={PATH}
                pathLength={1}
                ref={path}
              />
              {stages.map((stage, index) => (
                <circle
                  key={stage.key}
                  className={index < reached ? 'on' : ''}
                  cx={stage.x}
                  cy={stage.y}
                  r="8"
                />
              ))}
              <g ref={plane} transform="translate(950 130) rotate(45)">
                <circle className="m-plane-disc" r="25" />
                <Send x={-13} y={-11} width={24} height={24} />
              </g>
            </svg>
            <ol ref={list}>
              {stages.map((stage, index) => (
                <li
                  key={stage.key}
                  className={index < reached ? 'on' : ''}
                  style={
                    {
                      '--x': `${(stage.x / VIEW.width) * 100}%`,
                      '--y': `${(stage.y / VIEW.height) * 100}%`,
                    } as React.CSSProperties
                  }
                >
                  <h3>{stage.title}</h3>
                  <p>{stage.copy}</p>
                  {ready && (
                    <p className="m-stage-count">
                      <b>
                        <CountUp value={ddas[stage.key]} />
                      </b>{' '}
                      {stage.unit}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
