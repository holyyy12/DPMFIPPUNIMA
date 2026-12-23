import { z } from 'zod';
import { emailSender, serviceKey } from '@/lib/notifications/channels';
import { sendMail } from '@/lib/notifications/mail';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { siteOrigin } from '@/lib/site';
import { supabaseConfig } from '@/lib/supabase/rest';

const answer = (ok: boolean, message: string, status = 200) =>
  Response.json(
    { ok, message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );

/** Always answers the same, so nobody learns which addresses have an account. */
export async function POST(request: Request) {
  const input = z
    .object({ email: z.string().trim().toLowerCase().email().max(254) })
    .safeParse(await request.json().catch(() => null));
  if (!input.success) return answer(false, 'Tulis alamat email lengkap.', 400);
  const { email } = input.data;
  if (!emailSender())
    return answer(
      false,
      'Pengiriman email belum aktif. Hubungi Super Admin DPM untuk mengganti kata sandi.',
      503,
    );
  if (
    !(await withinLimit(request, 'reset')) ||
    !(await withinLimit(request, 'reset', email))
  )
    return answer(false, limitMessage('reset'), 429);
  try {
    const { url } = supabaseConfig();
    const key = serviceKey();
    const response = await fetch(`${url}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ type: 'recovery', email }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    // 404 and 422 mean there is no such account; the visitor is not told.
    if (response.status >= 500 || [401, 403].includes(response.status))
      throw new Error(`RESET_${response.status}`);
    const link = (await response.json()) as { hashed_token?: string };
    if (response.ok && link.hashed_token)
      await sendMail({
        to: email,
        subject: 'Ganti kata sandi akun DPM FIPP UNIMA',
        text: [
          'Ada permintaan untuk mengganti kata sandi akun Anda di situs DPM FIPP UNIMA.',
          `Buat kata sandi baru di sini: ${siteOrigin()}/aktivasi#reset=${link.hashed_token}`,
          'Tautan ini hanya bisa dipakai sekali dan berlaku sebentar.',
          'Bila bukan Anda yang meminta, abaikan email ini. Kata sandi Anda tidak berubah.',
        ].join('\n\n'),
      });
    return answer(
      true,
      'Bila email itu terdaftar, tautan untuk mengganti kata sandi sudah dikirim. Periksa juga folder spam.',
    );
  } catch (error) {
    console.error(
      'password reset',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return answer(false, 'Email belum bisa dikirim. Coba lagi nanti.', 503);
  }
}
