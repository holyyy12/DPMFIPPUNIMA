'use client';
import { useEffect, useState } from 'react';
import { Gavel, RotateCw, TriangleAlert, X } from 'lucide-react';

/**
 * Feedback for admin pages. Results of an action float above the page, so they
 * are visible wherever the person has scrolled to. Loading problems stay in
 * place and offer a way to try again.
 */
export function AdminNotice({
  loading,
  error,
  message,
  failed,
  onRetry,
}: {
  loading?: boolean;
  error?: string;
  message?: string;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const text = error || message;
  useEffect(() => {
    setHidden(false);
    if (error || !message) return;
    const timer = window.setTimeout(() => setHidden(true), 7000);
    return () => window.clearTimeout(timer);
  }, [error, message]);
  if (loading)
    return (
      <p className="v5-admin-message" role="status">
        Memuat data…
      </p>
    );
  if (failed)
    return (
      <div className="v5-admin-message error r-failed" role="alert">
        <span>{error || 'Data belum bisa dimuat.'}</span>
        {onRetry && (
          <button type="button" onClick={onRetry}>
            <RotateCw /> Coba lagi
          </button>
        )}
      </div>
    );
  if (!text || hidden) return null;
  return (
    <div
      className={error ? 'r-toast error' : 'r-toast'}
      role={error ? 'alert' : 'status'}
    >
      {error ? <TriangleAlert /> : <Gavel className="m-gavel" />}
      <p>{text}</p>
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label="Tutup pesan"
      >
        <X />
      </button>
    </div>
  );
}

/** Says why a save button is still disabled. */
export function Missing({ items }: { items: Array<string | false> }) {
  const left = items.filter(Boolean);
  return left.length ? (
    <p className="r-missing">Lengkapi dulu: {left.join(', ')}.</p>
  ) : null;
}
