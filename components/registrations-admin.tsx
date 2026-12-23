'use client';
import { useState } from 'react';
import { Check, Link2, X } from 'lucide-react';
import { roleCopy, roleLabel } from '@/lib/labels';
import type { AdminPortalSnapshot } from '@/lib/admin-portal';
import { Missing } from './admin-notice';

type Props = {
  data: AdminPortalSnapshot;
  runAction: (
    action: string,
    payload: Record<string, unknown>,
    success?: string,
  ) => Promise<unknown>;
};
type Registration = NonNullable<AdminPortalSnapshot['registrations']>[number];

/** Registrations that wait for a Super Admin. */
export function RegistrationsAdmin({ data, runAction }: Props) {
  const [copied, setCopied] = useState('');
  const waiting = data.registrations;
  if (!data.me?.roles.includes('super_admin'))
    return <p>Pendaftaran akun hanya bisa dikonfirmasi Super Admin.</p>;
  return (
    <section className="v4-panel v5-admin-form">
      <h2>Konfirmasi pendaftaran akun</h2>
      <p>
        Pengurus mendaftar sendiri lewat tautan pendaftaran. Akun baru aktif
        setelah Anda konfirmasi.
      </p>
      <button
        type="button"
        onClick={() => {
          const link = `${location.origin}/daftar-akun`;
          void navigator.clipboard
            .writeText(link)
            .then(() => setCopied('Tautan disalin.'))
            .catch(() => setCopied(`Salin tautan ini: ${link}`));
        }}
      >
        <Link2 /> Salin tautan pendaftaran
      </button>
      {copied && <p role="status">{copied}</p>}
      {!waiting ? (
        <p role="alert">Daftar pendaftaran belum bisa dimuat.</p>
      ) : waiting.length ? (
        <ul className="r-registrations">
          {waiting.map((item) => (
            <Decision
              key={item.id}
              item={item}
              data={data}
              runAction={runAction}
            />
          ))}
        </ul>
      ) : (
        <p className="v5-filter-empty">Belum ada pendaftaran yang menunggu.</p>
      )}
    </section>
  );
}

function Decision({ item, data, runAction }: Props & { item: Registration }) {
  const [roleKey, setRoleKey] = useState(item.role);
  const [unitId, setUnitId] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const ormawa = roleKey === 'ormawa';
  const role = data.roles.find((entry) => entry.key === roleKey);
  const units = (ormawa ? data.ormawaUnits : data.units).filter(
    (unit) => unit.status === 'active',
  );
  const needsUnit = ormawa || roleKey === 'organization_unit';
  const decide = (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(true);
    void runAction(action, { id: item.id, ...payload })
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };
  return (
    <li>
      <b>{item.name}</b>
      <small>{item.email}</small>
      <small>
        Mendaftar sebagai {roleLabel(item.role, item.role)}
        {item.unit && `, ${item.unit}`} ·{' '}
        {new Date(item.createdAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
      </small>
      {item.member && <small>Sudah punya akun mahasiswa.</small>}
      <fieldset disabled={busy}>
        <label>
          Peran
          <select
            value={roleKey}
            onChange={(event) => {
              setRoleKey(event.target.value);
              setUnitId('');
            }}
          >
            {data.roles
              .filter((entry) => entry.status === 'active')
              .map((entry) => (
                <option key={entry.id} value={entry.key}>
                  {roleLabel(entry.key, entry.name)}
                </option>
              ))}
          </select>
          <small aria-live="polite">
            {role && roleCopy(role.key, role.description)}
          </small>
        </label>
        {needsUnit && (
          <label>
            {ormawa ? 'ORMAWA' : 'Unit DPM'}
            <select
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
            >
              <option value="">
                {ormawa ? 'Pilih ORMAWA' : 'Pilih unit DPM'}
              </option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
            {!units.length && (
              <small>
                Belum ada pilihan. Tambahkan dulu di tab{' '}
                {ormawa ? 'Unit ORMAWA' : 'Unit DPM'}.
              </small>
            )}
          </label>
        )}
        <Missing
          items={[needsUnit && !unitId && (ormawa ? 'ORMAWA' : 'unit DPM')]}
        />
        {asking ? (
          <div
            className="r-actions"
            role="group"
            aria-label="Tolak pendaftaran"
          >
            <p>Hapus pendaftaran ini? Orangnya harus mendaftar ulang.</p>
            <button type="button" onClick={() => decide('account.reject')}>
              Ya, tolak
            </button>
            <button type="button" onClick={() => setAsking(false)}>
              Batal
            </button>
          </div>
        ) : (
          <>
            <p>
              Tanyakan kode pendaftaran {item.name} lewat WhatsApp. Kodenya
              harus <b>{item.code}</b>.
            </p>
            <div className="r-actions">
              <button
                type="button"
                className="primary"
                disabled={needsUnit && !unitId}
                onClick={() =>
                  decide('account.confirm', {
                    roleKey,
                    unitId: needsUnit && !ormawa ? unitId : '',
                    ormawaUnitId: ormawa ? unitId : '',
                  })
                }
              >
                <Check /> {busy ? 'Memproses…' : 'Konfirmasi'}
              </button>
              <button type="button" onClick={() => setAsking(true)}>
                <X /> Tolak
              </button>
            </div>
          </>
        )}
      </fieldset>
    </li>
  );
}
