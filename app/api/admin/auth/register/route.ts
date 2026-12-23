import { z } from 'zod';
import { deliverPending } from '@/lib/notifications/deliver';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { verifySession } from '@/lib/supabase/auth';
import { supabaseRpc, visitorRpc } from '@/lib/supabase/rest';

const wanted = {
  role: z.enum(['chairperson', 'secretary', 'organization_unit', 'ormawa'], {
    message: 'Pilih peran Anda.',
  }),
  unit: z.string().trim().max(120).default(''),
};
const unitNamed = (value: { role: string; unit: string }) =>
  !['organization_unit', 'ormawa'].includes(value.role) || !!value.unit;
const unitMessage = 'Tulis nama unit atau ORMAWA Anda.';
const memberSchema = z
  .object({ member: z.literal(true), ...wanted })
  .refine(unitNamed, unitMessage);
const schema = z
  .object({
    name: z.string().trim().min(1, 'Tulis nama lengkap Anda.').max(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .email('Tulis alamat email lengkap.'),
    password: z
      .string()
      .min(8, 'Kata sandi sedikitnya 8 karakter.')
      .refine(
        (value) => new TextEncoder().encode(value).length <= 72,
        'Kata sandi paling panjang 72 karakter.',
      ),
    ...wanted,
  })
  .refine(unitNamed, unitMessage);
const answer = (ok: boolean, message: string, status = 200, code?: string) =>
  Response.json(
    { ok, message, code },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );

const reasons: Record<string, string> = {
  INVALID_REGISTRATION: 'Periksa isian Anda, lalu coba lagi.',
  LOGIN_REQUIRED: 'Sesi Anda sudah berakhir. Log in lagi, lalu daftar.',
  ALREADY_ADMIN: 'Akun Anda sudah punya akses admin.',
  REGISTRATION_WAITING:
    'Sudah ada pendaftaran dengan email ini yang menunggu. Hubungi Super Admin DPM.',
  REGISTRATION_FULL:
    'Terlalu banyak pendaftaran yang menunggu. Hubungi Super Admin DPM.',
};

/**
 * A signed-in member asks for a role with their own account. Everyone else gets
 * the same answer whether or not the address already has an account.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    member?: unknown;
  } | null;
  const member = body?.member === true;
  const input = member ? memberSchema.safeParse(body) : schema.safeParse(body);
  if (!input.success)
    return answer(
      false,
      input.error.issues[0]?.message ?? 'Periksa isian Anda.',
      400,
    );
  if (!(await withinLimit(request, 'register')))
    return answer(false, limitMessage('register'), 429);
  const { data } = input;
  let code: string;
  try {
    if ('member' in data) {
      const session = await verifySession();
      if (!session) return answer(false, reasons.LOGIN_REQUIRED, 401);
      code = await supabaseRpc<string>(
        'request_admin_role',
        { p_role: data.role, p_unit: data.unit },
        { accessToken: session.token, noStore: true },
      );
    } else
      code = await visitorRpc<string>('register_admin', {
        p_email: data.email,
        p_name: data.name,
        p_password: data.password,
        p_role: data.role,
        p_unit: data.unit,
      });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'UNKNOWN';
    if (!reasons[reason]) console.error('admin registration', reason);
    return answer(
      false,
      reasons[reason] ?? 'Pendaftaran belum bisa dikirim. Coba lagi nanti.',
      reasons[reason] ? 400 : 503,
    );
  }
  await deliverPending();
  return answer(
    true,
    'Pendaftaran terkirim. Akses admin aktif setelah Super Admin mengonfirmasinya.',
    200,
    code,
  );
}
