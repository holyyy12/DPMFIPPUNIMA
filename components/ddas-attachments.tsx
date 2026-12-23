'use client';
import { useCallback, useEffect, useState } from 'react';

type StoredFile = {
  id: string;
  name: string;
  url: string;
  size: number;
  by?: string | null;
};
type Evidence = {
  files: StoredFile[];
  staffFiles: StoredFile[];
  notes: Array<{
    id: string;
    body: string;
    by?: string | null;
    ormawa?: string | null;
    createdAt: string;
  }>;
  replies: Array<{ id: string; body: string; createdAt: string }>;
  body?: string;
  contact?: { email?: string | null; whatsapp?: string | null } | null;
  legacyMissing?: number;
};
const empty: Evidence = {
  files: [],
  staffFiles: [],
  notes: [],
  replies: [],
};

/** Everything private about one case, read again after each change to it. */
export function useDdasEvidence(caseId: string) {
  const [data, setData] = useState<Evidence>(empty);
  const [message, setMessage] = useState('Memuat isi aspirasi…');
  const reload = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/admin/ddas/evidence?caseId=${caseId}`,
        { cache: 'no-store' },
      );
      const body = (await response.json()) as Partial<Evidence> & {
        message?: string;
      };
      if (!response.ok) throw new Error(body.message);
      setData({ ...empty, ...body });
      setMessage('');
    } catch (cause) {
      setMessage(
        cause instanceof Error && !(cause instanceof TypeError) && cause.message
          ? cause.message
          : 'Isi aspirasi belum termuat. Periksa koneksi, lalu muat ulang.',
      );
    }
  }, [caseId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, message, reload };
}

export function DdasFiles({ files }: { files: StoredFile[] }) {
  return (
    <ul className="ddas-upload-list">
      {files.map((file) => (
        <li key={file.id}>
          {file.url ? (
            <a href={file.url} target="_blank" rel="noreferrer">
              Unduh {file.name}
            </a>
          ) : (
            <span>{file.name} (tautan belum tersedia)</span>
          )}
          <small>
            {' '}
            · {(file.size / 1024 / 1024).toFixed(2)} MB
            {file.by && ` · ${file.by}`}
          </small>
        </li>
      ))}
    </ul>
  );
}

export function DdasAttachments({
  data,
  message,
}: {
  data: Evidence;
  message: string;
}) {
  const { email, whatsapp } = data.contact ?? {};
  return (
    <section className="v4-panel">
      <h2>Isi aspirasi</h2>
      {message && <p role="status">{message}</p>}
      {data.body && <p style={{ whiteSpace: 'pre-wrap' }}>{data.body}</p>}
      {(email || whatsapp) && (
        <p>
          Kontak pelapor:{' '}
          {[
            email && (
              <a key="email" href={`mailto:${email}`}>
                {email}
              </a>
            ),
            whatsapp && (
              <a
                key="whatsapp"
                href={`https://wa.me/${whatsapp.replace(/\D/g, '').replace(/^0/, '62')}`}
                target="_blank"
                rel="noreferrer"
              >
                {whatsapp}
              </a>
            ),
          ]
            .filter(Boolean)
            .flatMap((item, index) => (index ? [' · ', item] : [item]))}
        </p>
      )}
      {data.files.length > 0 && (
        <>
          <DdasFiles files={data.files} />
          <small>
            Lampiran belum dipindai otomatis. Buka hanya yang Anda percaya.
          </small>
        </>
      )}
      {!!data.legacyMissing && (
        <p>
          {data.legacyMissing} lampiran tidak ikut tersimpan. Minta pelapor
          mengirimnya lagi.
        </p>
      )}
      {!message && !data.files.length && !data.legacyMissing && (
        <p>Tidak ada lampiran.</p>
      )}
    </section>
  );
}
