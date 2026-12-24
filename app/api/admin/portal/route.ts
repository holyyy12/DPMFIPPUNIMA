import { z } from 'zod';
import { deliverPending } from '@/lib/notifications/deliver';
import { emailSender } from '@/lib/notifications/channels';
import { sendMail } from '@/lib/notifications/mail';
import { siteOrigin } from '@/lib/site';
import { encrypt } from '@/lib/security/crypto';
import { verifyAdminSession } from '@/lib/supabase/auth';
import { supabaseConfig, supabaseRpc } from '@/lib/supabase/rest';

const actionSchema = z.object({
  action: z.enum([
    'notification.mark_read',
    'notification.mark_all_read',
    'setting.save',
    'permission.set',
    'ddas.status',
    'ddas.public_update',
    'ddas.internal_note',
    'content.save',
    'content.delete',
    'content.pin',
    'content.unpin',
    'ddar.save',
    'ddar.archive',
    'ddar.restore',
    'ddar.delete',
    'approval.submit',
    'approval.decide',
    'survey.save',
    'survey.close',
    'survey.reopen',
    'unit.save',
    'account.confirm',
    'account.reject',
    'period.activate',
    'period.create',
    'organization.save',
    'ormawa.unit.save',
    'ormawa.unit.assign',
    'ddas.assign',
    'ddas.attach',
    'ddas.priority',
    'ddas.outcome_save',
    'ddas.outcome_remove',
  ]),
  payload: z.record(z.string(), z.unknown()).default({}),
});

/** Plain sentences for the rules the database enforces. */
const reasons: Record<string, string> = {
  FORBIDDEN: 'Akun Anda tidak punya izin untuk tindakan ini.',
  NOT_FOUND: 'Data ini sudah tidak ada. Muat ulang halaman.',
  INVALID_TRANSITION:
    'Status tidak bisa langsung ke langkah itu. Muat ulang halaman, lalu pilih langkah berikutnya.',
  DPM_ONLY: 'Tindakan ini hanya bisa dilakukan DPM.',
  CASE_CLOSED:
    'Aspirasi ini sudah selesai. Buka kembali dulu sebelum meneruskannya.',
  HANDLER_REQUIRED: 'Pilih unit DPM atau ORMAWA yang menangani.',
  INVALID_HANDLER: 'Unit yang dipilih sudah tidak aktif.',
  NOTHING_CHANGED: 'Aspirasi ini sudah ditangani pilihan tersebut.',
  MESSAGE_REQUIRED: 'Tulis pesannya dulu.',
  MESSAGE_TOO_LONG: 'Pesan terlalu panjang. Persingkat dulu.',
  APPROVAL_REQUIRED:
    'Tulisan unit perlu disetujui sebelum terbit. Simpan sebagai draf, lalu ajukan.',
  IN_REVIEW: 'Tulisan ini sedang ditinjau, jadi belum bisa diubah.',
  APPROVAL_NOT_PENDING: 'Tulisan ini sudah diputuskan. Muat ulang halaman.',
  SELF_APPROVAL_FORBIDDEN: 'Tulisan sendiri harus disetujui orang lain.',
  SURVEY_LIMIT:
    'Sudah ada 10 survei yang dibuka. Tutup salah satunya terlebih dahulu.',
  INVALID_CLOSE_DATE: 'Tanggal tutup harus setelah hari ini.',
  INVALID_ORGANIZATION:
    'Isi nama 3–180 huruf dan alamat halaman dengan huruf kecil, angka, atau tanda hubung.',
  NOT_PUBLISHED: 'Terbitkan beritanya dulu, baru bisa dipin.',
  NOT_FINISHED: 'Hasil bisa ditampilkan setelah aspirasi selesai.',
  INVALID_OUTCOME: 'Isi judul 8–140 huruf dan ringkasan 20–1000 huruf.',
  OUTCOME_IDENTITY:
    'Hapus nomor tiket, email, atau deretan nomor dari judul dan ringkasan.',
  INVALID_LINK: 'Gunakan tautan yang diawali https://.',
  SUPER_ADMIN_REQUIRED: 'Tindakan ini hanya untuk Super Admin.',
};

const registrationSchema = z.object({
  id: z.string().uuid(),
  roleKey: z.string().max(60).default(''),
  unitId: z.union([z.string().uuid(), z.literal('')]).default(''),
  ormawaUnitId: z.union([z.string().uuid(), z.literal('')]).default(''),
});

/** Confirms or rejects a registration, then tells its owner by email. */
async function decideRegistration(
  confirm: boolean,
  payload: unknown,
  token: string,
) {
  const input = registrationSchema.parse(payload);
  let email: string | undefined;
  if (confirm) {
    const { url, anon } = supabaseConfig();
    const response = await fetch(`${url}/functions/v1/confirm-admin`, {
      method: 'POST',
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      cache: 'no-store',
    });
    const result = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      email?: string;
    };
    if (!response.ok || !result.ok)
      return Response.json(
        {
          ok: false,
          message: result.message ?? 'Layanan akun belum tersedia.',
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    email = result.email;
  } else
    ({ email } = await supabaseRpc<{ email: string }>(
      'reject_admin_registration',
      { p_id: input.id },
      { accessToken: token, noStore: true },
    ));
  const told =
    !!email &&
    !!emailSender() &&
    (await sendMail({
      to: email,
      subject: confirm
        ? 'Akun portal admin DPM sudah aktif'
        : 'Pendaftaran akun portal admin DPM ditolak',
      text: confirm
        ? `Super Admin sudah mengonfirmasi akun Anda. Masuk di sini: ${siteOrigin()}/admin/login`
        : 'Super Admin belum bisa menerima pendaftaran akun Anda di portal admin DPM FIPP UNIMA. Hubungi pengurus DPM bila menurut Anda ini keliru.',
    }).then(
      () => true,
      () => false,
    ));
  return Response.json(
    {
      ok: true,
      message: `${confirm ? 'Akun sudah aktif.' : 'Pendaftaran ditolak.'} ${told ? 'Pemiliknya dikabari lewat email.' : 'Kabari pemiliknya langsung.'}`,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET() {
  try {
    const session = await verifyAdminSession();
    if (!session)
      return Response.json(
        { ok: false, message: 'Sesi admin diperlukan.' },
        { status: 403 },
      );
    const data = await supabaseRpc<Record<string, unknown>>(
      'get_admin_portal_snapshot',
      {},
      { accessToken: session.token, noStore: true },
    );
    const me = data.me as { roles?: string[] } | undefined;
    if (me?.roles?.includes('super_admin'))
      data.registrations = await supabaseRpc(
        'list_admin_registrations',
        {},
        { accessToken: session.token, noStore: true },
      ).catch(() => null);
    return Response.json(
      { ok: true, data },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('admin portal snapshot', error);
    return Response.json(
      {
        ok: false,
        message: 'Data belum bisa dimuat. Coba lagi beberapa saat lagi.',
      },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await verifyAdminSession();
    if (!session)
      return Response.json(
        { ok: false, message: 'Sesi admin diperlukan.' },
        { status: 403 },
      );
    const input = actionSchema.parse(await request.json());
    if (input.action.startsWith('ddar.')) {
      const data = await supabaseRpc(
        'manage_ddar',
        { p_action: input.action, p_payload: input.payload },
        { accessToken: session.token, noStore: true },
      );
      return Response.json(
        { ok: true, data },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (input.action === 'content.pin' || input.action === 'content.unpin') {
      const data = await supabaseRpc(
        'pin_news',
        { p_id: input.payload.id, p_pinned: input.action === 'content.pin' },
        { accessToken: session.token, noStore: true },
      );
      return Response.json(
        { ok: true, data },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (input.action.startsWith('account.'))
      return await decideRegistration(
        input.action === 'account.confirm',
        input.payload,
        session.token,
      );
    if (
      input.action === 'ormawa.unit.save' ||
      input.action === 'ormawa.unit.assign'
    ) {
      const data = await supabaseRpc<{
        ok: boolean;
        id?: string;
        code?: string;
      }>(
        'manage_ormawa_unit',
        { p_action: input.action, p_payload: input.payload },
        { accessToken: session.token, noStore: true },
      );
      const messages: Record<string, string> = {
        duplicate_unit: 'Nama atau kode ORMAWA Unit sudah digunakan.',
        invalid_input:
          'Isi nama dan kode 2–40 karakter: huruf, angka, tanda hubung atau garis bawah.',
        invalid_unit: 'Pilih ORMAWA Unit yang aktif.',
        unit_not_found: 'ORMAWA Unit tidak ditemukan.',
        ormawa_role_required:
          'Pengguna harus memiliki role ORMAWA terlebih dahulu.',
      };
      return Response.json(
        {
          ok: data.ok,
          data,
          message: data.ok
            ? 'ORMAWA Unit berhasil disimpan.'
            : (messages[data.code ?? ''] ?? 'Perubahan ORMAWA Unit gagal.'),
        },
        {
          status: data.ok ? 200 : 400,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }
    if (
      ['period.activate', 'period.create', 'organization.save'].includes(
        input.action,
      )
    ) {
      const data = await supabaseRpc(
        'manage_admin_directory',
        { p_action: input.action, p_payload: input.payload },
        { accessToken: session.token, noStore: true },
      );
      return Response.json(
        { ok: true, data },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (input.action === 'unit.save') {
      const payload = input.payload;
      const data = await supabaseRpc<{
        ok: boolean;
        id?: string;
        error?: string;
      }>(
        'create_admin_unit',
        {
          p_name: payload.name,
          p_slug: payload.slug,
          p_code: payload.code,
          p_description: payload.description ?? '',
          p_unit_type: payload.unitType ?? 'commission',
        },
        { accessToken: session.token, noStore: true },
      );
      if (!data.ok) {
        const messages: Record<string, string> = {
          INVALID_UNIT: 'Nama dan kode unit wajib diisi.',
          NO_ACTIVE_PERIOD:
            'Belum ada periode aktif. Aktifkan periode kepengurusan sebelum menambah unit.',
          DUPLICATE_UNIT:
            'Kode atau nama unit sudah digunakan pada periode aktif.',
        };
        return Response.json(
          {
            ok: false,
            message:
              messages[data.error ?? ''] ?? 'Unit tidak dapat ditambahkan.',
          },
          { status: 400 },
        );
      }
      return Response.json({ ok: true, data });
    }
    const payload = { ...input.payload };
    if (
      input.action === 'ddas.internal_note' &&
      typeof payload.message === 'string' &&
      payload.message.trim()
    )
      payload.message = await encrypt(
        payload.message.trim().slice(0, 5000),
        process.env.ENCRYPTION_KEY_CURRENT ?? '',
      );
    const data = await supabaseRpc<{ ok: boolean; id?: string }>(
      ['ddas.priority', 'ddas.outcome_save', 'ddas.outcome_remove'].includes(
        input.action,
      )
        ? 'manage_ddas_case'
        : 'admin_portal_action',
      { p_action: input.action, p_payload: payload },
      { accessToken: session.token, noStore: true },
    );
    if (!input.action.startsWith('notification.')) await deliverPending();
    return Response.json({ ok: true, data });
  } catch (error) {
    const reason = error instanceof Error ? reasons[error.message] : undefined;
    if (!reason) console.error('admin portal action', error);
    return Response.json(
      {
        ok: false,
        message: reason ?? 'Belum tersimpan. Periksa isian, lalu coba lagi.',
      },
      { status: 400 },
    );
  }
}
