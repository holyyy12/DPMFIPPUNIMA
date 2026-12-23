'use client';
import { useEffect, useState } from 'react';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { DdasForm } from './ddas-form';
import { TrackingForm } from './tracking-form';

type Receipt = { ticket: string; secret: string };
export function DdasWorkspace({ emailUpdates }: { emailUpdates: boolean }) {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  useEffect(() => {
    const listener = (event: Event) =>
      setReceipts((current) => [
        ...current.filter(
          (x) => x.ticket !== (event as CustomEvent<Receipt>).detail.ticket,
        ),
        (event as CustomEvent<Receipt>).detail,
      ]);
    window.addEventListener('ddas:submitted', listener);
    return () => window.removeEventListener('ddas:submitted', listener);
  }, []);
  return (
    <section className="v5-shell v5-ddas-workspace">
      <article className="v5-ddas-step" id="kirim-aspirasi">
        <header>
          <div>
            <h2>Kirim aspirasi</h2>
            <p>
              Ceritakan keluhan, usulan, atau masalah Anda. Boleh tanpa nama.
            </p>
          </div>
        </header>
        <DdasForm emailUpdates={emailUpdates} />
      </article>
      <div className="v5-ddas-side">
        {receipts.length > 0 && (
          <article className="v5-ddas-step">
            <header>
              <div>
                <h2>Baru Anda kirim</h2>
                <p>Daftar ini hilang saat halaman ditutup.</p>
              </div>
            </header>
            <div className="v5-ticket-list">
              {receipts.map((x) => (
                <div key={x.ticket}>
                  <ClipboardList />
                  <span>
                    <b>{x.ticket}</b>
                    <small>Diterima, menunggu ditinjau</small>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('ddas:track', { detail: x }),
                      );
                      document
                        .querySelector('#lacak-aspirasi')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Lacak <ArrowRight />
                  </button>
                </div>
              ))}
            </div>
          </article>
        )}
        <article className="v5-ddas-step" id="lacak-aspirasi">
          <header>
            <div>
              <h2>Lacak aspirasi</h2>
              <p>Sudah pernah mengirim? Lihat perkembangannya di sini.</p>
            </div>
          </header>
          <TrackingForm />
        </article>
      </div>
    </section>
  );
}
