'use client';
import { useEffect, useState } from 'react';
type Survey = {
  id: string;
  title: string;
  options: string[];
  responses: number;
  results: { option: string; count: number }[];
};
export function PublicSurveys() {
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [message, setMessage] = useState('Memuat survei…');
  const [busy, setBusy] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  async function load() {
    const r = await fetch('/api/surveys', { cache: 'no-store' });
    const p = (await r.json()) as {
      ok: boolean;
      data?: Survey[];
      message?: string;
    };
    if (!r.ok) throw Error(p.message);
    setSurveys(p.data ?? []);
  }
  useEffect(() => {
    void load()
      .then(() => setMessage(''))
      .catch(() => setMessage('Survei belum dapat dimuat.'));
  }, []);
  return (
    <>
      {message && (
        <p className="survey-feedback" role="status">
          {message}
        </p>
      )}
      <div className="v5-survey-grid">
        {surveys.map((s) => (
          <article key={s.id}>
            <h3>{s.title}</h3>
            <p>{s.responses} respons masuk</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setBusy(s.id);
                try {
                  const r = await fetch('/api/surveys', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      id: s.id,
                      option: f.get('option'),
                      consent: f.get('consent') === 'on',
                    }),
                  });
                  const p = (await r.json()) as {
                    ok: boolean;
                    message: string;
                  };
                  setAnswers((all) => ({ ...all, [s.id]: p.message }));
                  if (p.ok) await load();
                } catch {
                  setAnswers((all) => ({
                    ...all,
                    [s.id]: 'Pilihan belum tersimpan. Coba lagi.',
                  }));
                } finally {
                  setBusy('');
                }
              }}
            >
              {s.options.map((o, i) => {
                const votes = s.results.find((r) => r.option === o)?.count ?? 0;
                return (
                  <label
                    className="survey-choice m-ballot"
                    key={i}
                    style={
                      {
                        '--share': s.responses ? votes / s.responses : 0,
                      } as React.CSSProperties
                    }
                  >
                    <input type="radio" name="option" value={o} required />
                    <span>
                      {o} · {votes} suara
                    </span>
                  </label>
                );
              })}
              <label className="survey-choice">
                <input type="checkbox" name="consent" required />
                <span>
                  Saya setuju pilihan ini dihitung dalam hasil survei.
                </span>
              </label>
              <button className="native-button" disabled={!!busy}>
                {busy === s.id ? 'Mengirim…' : 'Kirim pilihan'}
              </button>
              {answers[s.id] && <p role="status">{answers[s.id]}</p>}
            </form>
          </article>
        ))}
      </div>
      {!message && !surveys.length && (
        <p className="v5-filter-empty">Belum ada survei yang dibuka.</p>
      )}
    </>
  );
}
