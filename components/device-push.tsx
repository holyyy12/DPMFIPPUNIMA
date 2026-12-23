'use client';
import { BellOff, BellRing } from 'lucide-react';
import { type Receipt, useDevicePush } from '@/lib/push-client';

/** Turns device notifications on or off, for an admin or for one aspiration. */
export function DevicePush({ receipt }: { receipt?: Receipt }) {
  const { state, busy, problem, enable, disable } = useDevicePush(receipt);
  // A reporter without this option still has the tracking page.
  if (state === 'checking' || (state === 'unavailable' && receipt)) return null;
  const copy = {
    unavailable:
      'Belum tersedia di browser ini atau belum diaktifkan di situs.',
    'home-screen':
      'Di iPhone dan iPad, buka menu Bagikan, pilih Tambah ke Layar Utama, lalu buka situs dari ikon itu.',
    blocked:
      'Notifikasi diblokir. Izinkan lewat ikon di samping alamat situs, lalu muat ulang halaman.',
    off: receipt
      ? 'Perangkat ini memberi tahu saat DPM mengabari aspirasi Anda. Isi aspirasi tidak ikut tampil.'
      : 'Aspirasi baru dan tugas Anda muncul di perangkat ini walau portal sedang ditutup.',
    on: receipt
      ? 'Perangkat ini akan memberi tahu saat ada kabar baru.'
      : 'Aktif di perangkat ini. Aktifkan juga di perangkat lain bila perlu.',
  }[state];
  return (
    <div className="r-device" data-on={state === 'on' || undefined}>
      {state === 'on' ? <BellRing /> : <BellOff />}
      <p>
        <b>Notifikasi di perangkat ini</b>
        <small role={problem ? 'alert' : undefined}>{problem || copy}</small>
      </p>
      {(state === 'off' || state === 'on') && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void (state === 'on' ? disable() : enable())}
        >
          {busy ? 'Memproses…' : state === 'on' ? 'Matikan' : 'Aktifkan'}
        </button>
      )}
    </div>
  );
}
