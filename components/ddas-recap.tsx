'use client';
import { useState } from 'react';
import {
  durationText,
  hoursBetween,
  inRange,
  recap,
} from '@/lib/domain/recap.mjs';
import { downloadCsv } from '@/lib/csv';
import {
  caseHandler,
  ddasStatus,
  priorityLabel,
  ratingLabel,
} from '@/lib/labels';
import { AdminNotice } from './admin-notice';
import { useAdminPortal } from './use-admin-portal';

const localDay = (value: Date | string) =>
  new Date(value).toLocaleDateString('sv-SE');
const daysAgo = (days: number) =>
  localDay(new Date(Date.now() - days * 86_400_000));

function Breakdown({
  title,
  rows,
  total,
}: {
  title: string;
  rows: Array<{ label: string; count: number }>;
  total: number;
}) {
  return (
    <section className="v4-panel">
      <header>
        <h2>{title}</h2>
      </header>
      <ul className="r-flow">
        {rows.map(({ label, count }) => (
          <li key={label}>
            <span>{label}</span>
            <i style={{ '--share': count / total } as React.CSSProperties} />
            <strong>{count}</strong>
            <small>{Math.round((count / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DdasRecap() {
  const { data, loading, error, failed, message, reload } = useAdminPortal();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const presets = [
    { label: 'Semua waktu', from: '', to: '' },
    { label: '30 hari terakhir', from: daysAgo(29), to: localDay(new Date()) },
    ...data.periods
      .filter((period) => period.starts_at)
      .map((period) => ({
        label: `Periode ${period.name}`,
        from: localDay(period.starts_at!),
        to: period.ends_at ? localDay(period.ends_at) : '',
      })),
  ];
  const chosen = presets.findIndex((x) => x.from === from && x.to === to);
  const targetDays =
    Number(data.settings['service.ddas_first_response_days']) || 2;
  const cases = inRange(data.ddasCases, from, to);
  const numbers = recap(cases, {
    targetDays,
    status: ddasStatus,
    handler: caseHandler,
  });
  const round = (hours: number | null) =>
    hours === null ? '' : Math.round(hours * 10) / 10;
  // No ticket, subject, or contact: the file may be passed around.
  const download = () =>
    downloadCsv(
      `rekap-ddas-${from || 'awal'}-${to || localDay(new Date())}.csv`,
      [
        [
          'Tanggal masuk',
          'Kategori',
          'Status',
          'Prioritas',
          'Ditangani oleh',
          'Jam sampai tanggapan pertama',
          'Jam sampai selesai',
          'Penilaian pelapor',
        ],
        ...cases.map((item) => [
          localDay(item.submitted_at),
          item.category ?? '',
          ddasStatus(item.status),
          priorityLabel(item.priority),
          caseHandler(item),
          round(hoursBetween(item.submitted_at, item.first_response_at)),
          round(hoursBetween(item.submitted_at, item.finished_at)),
          item.rating ? ratingLabel(item.rating) : '',
        ]),
      ],
    );
  const stats = [
    ['Aspirasi masuk', numbers.total, `${numbers.finished} sudah selesai`],
    [
      'Tanggapan pertama',
      durationText(numbers.firstResponse),
      numbers.answered
        ? `${numbers.answeredInTime} dari ${numbers.answered} dalam ${targetDays} hari`
        : 'Belum ada yang ditanggapi',
    ],
    [
      'Lama penanganan',
      durationText(numbers.handling),
      numbers.handled
        ? `Nilai tengah dari ${numbers.handled} aspirasi`
        : 'Belum ada yang selesai',
    ],
    ['Perlu ditanggapi', numbers.waiting, 'Saat ini'],
  ] as const;
  return (
    <div className="v4-admin-content">
      <header className="v4-admin-title">
        <div>
          <h1>Rekap D-DAS</h1>
          <p>Dihitung dari aspirasi yang masuk pada rentang tanggal ini.</p>
        </div>
        <div>
          <button
            type="button"
            className="primary"
            disabled={!cases.length}
            onClick={download}
          >
            Unduh rekap
          </button>
        </div>
      </header>
      <AdminNotice
        loading={loading}
        error={error}
        failed={failed}
        message={message}
        onRetry={() => void reload()}
      />
      <div className="r-range">
        <label>
          Rentang
          <select
            value={chosen}
            onChange={(event) => {
              const preset = presets[Number(event.target.value)];
              if (!preset) return;
              setFrom(preset.from);
              setTo(preset.to);
            }}
          >
            {chosen < 0 && <option value={-1}>Tanggal pilihan</option>}
            {presets.map((preset, index) => (
              <option key={preset.label} value={index}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dari
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Sampai
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      {cases.length ? (
        <>
          <div className="v4-admin-stats r-stats">
            {stats.map(([label, value, note]) => (
              <article key={label}>
                <p>{label}</p>
                <strong>{value}</strong>
                <small>{note}</small>
              </article>
            ))}
          </div>
          <div className="r-recap">
            <Breakdown
              title="Kategori"
              rows={numbers.byCategory}
              total={cases.length}
            />
            <Breakdown
              title="Status"
              rows={numbers.byStatus}
              total={cases.length}
            />
            <Breakdown
              title="Ditangani oleh"
              rows={numbers.byHandler}
              total={cases.length}
            />
            {numbers.rated ? (
              <Breakdown
                title="Apakah membantu menurut pelapor"
                rows={numbers.ratings.map(({ key, count }) => ({
                  label: ratingLabel(key),
                  count,
                }))}
                total={numbers.rated}
              />
            ) : (
              <section className="v4-panel">
                <header>
                  <h2>Apakah membantu menurut pelapor</h2>
                </header>
                <p className="r-quiet">
                  Belum ada penilaian. Pelapor bisa menilai setelah aspirasinya
                  selesai.
                </p>
              </section>
            )}
          </div>
        </>
      ) : (
        !loading &&
        !failed && (
          <p className="v5-filter-empty">
            Tidak ada aspirasi yang masuk pada rentang ini.
          </p>
        )
      )}
    </div>
  );
}
