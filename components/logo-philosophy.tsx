'use client';

import { useEffect, useRef, useState } from 'react';

const meanings = [
  [
    'Dewi keadilan dan penutup mata',
    'Melambangkan keadilan yang objektif dan tidak pandang bulu (imparsial). Penegakan aturan serta penyaluran aspirasi mahasiswa dilakukan secara jujur, adil, dan tanpa diskriminasi demi kemaslahatan seluruh mahasiswa FIPP.',
  ],
  [
    'Timbangan dan palu sidang',
    'Timbangan melambangkan keseimbangan, objektivitas, dan ketelitian dalam menimbang aspirasi dan merumuskan kebijakan. Palu melambangkan fungsi legislasi, pengambilan keputusan yang tegas, serta wewenang sidang DPM.',
  ],
  [
    'Perisai pelindung',
    'Melambangkan DPM FIPP sebagai perisai pelindung hak-hak mahasiswa dan benteng penegak aturan, menjalankan fungsi pengawasan (controlling) guna menjaga transparansi, integritas, dan ketertiban di fakultas.',
  ],
  [
    'Bunga teratai dan buku terbuka',
    'Melambangkan perpaduan bunga teratai yang mekar dan buku terbuka sebagai simbol kebijaksanaan, kesucian niat, serta sumber ilmu pengetahuan dan dasar hukum. DPM FIPP tumbuh sebagai lembaga legislatif yang berakar pada intelektualitas, integritas, dan pengabdian demi kemajuan seluruh mahasiswa FIPP.',
  ],
] as const;

export function LogoPhilosophy() {
  const list = useRef<HTMLDListElement>(null);
  const [part, setPart] = useState(0);
  // The part being read lights up in the crest beside it.
  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setPart(items.indexOf(entry.target));
      },
      { rootMargin: '-42% 0px -48% 0px' },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  return (
    <section className="r-philosophy" id="filosofi-logo">
      <div className="v5-shell">
        <header>
          <span className="m-crest" data-part={part}>
            <img
              src="/dpm-crest.png"
              width={297}
              height={340}
              alt="Logo DPM FIPP: dewi keadilan memegang palu dan timbangan di dalam perisai, di atas teratai dan buku terbuka"
            />
            <img src="/dpm-crest.png" width={297} height={340} alt="" />
          </span>
          <h2>Filosofi logo</h2>
          <p>Legislatif DPM FIPP</p>
        </header>
        <dl ref={list}>
          {meanings.map(([title, text], index) => (
            <div key={title} className={index === part ? 'on' : ''}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
