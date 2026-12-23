import { ddasResponseSchema } from '@/lib/contracts/ddas';
import { deliverPending } from '@/lib/notifications/deliver';
import { encrypt, hmac } from '@/lib/security/crypto';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { visitorRpc } from '@/lib/supabase/rest';

const reasons: Record<string, string> = {
  NOT_VERIFIED: 'Kode tidak dapat diverifikasi. Lacak ulang aspirasi Anda.',
  CASE_CLOSED:
    'Aspirasi ini sudah ditutup. Kirim aspirasi baru bila masih ada masalah.',
  REPLY_LIMIT: 'Anda sudah mengirim 10 balasan hari ini. Coba lagi besok.',
  NOT_FINISHED: 'Penilaian dibuka setelah penanganan selesai.',
};
const answer = (body: { ok: boolean; message: string }, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });

export async function POST(request: Request) {
  const parsed = ddasResponseSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return answer(
      { ok: false, message: 'Tulis balasan sedikitnya 5 huruf.' },
      400,
    );
  const input = parsed.data;
  try {
    if (!(await withinLimit(request, 'reply')))
      return answer({ ok: false, message: limitMessage('reply') }, 429);
    const pepper = process.env.DDAS_SECRET_PEPPER;
    if (!pepper || pepper.includes('SET_IN_'))
      throw new Error('BACKEND_NOT_CONFIGURED');
    const codes = {
      p_ticket: input.ticket,
      p_secret_hash: await hmac(input.secret, pepper),
    };
    if ('message' in input)
      await visitorRpc('reply_ddas', {
        ...codes,
        p_body_ciphertext: await encrypt(
          input.message,
          process.env.ENCRYPTION_KEY_CURRENT ?? '',
        ),
      });
    else await visitorRpc('rate_ddas', { ...codes, p_rating: input.rating });
    await deliverPending();
    return answer({
      ok: true,
      message:
        'message' in input ? 'Balasan terkirim.' : 'Penilaian tersimpan.',
    });
  } catch (error) {
    const reason = error instanceof Error ? reasons[error.message] : undefined;
    if (!reason)
      console.error(
        'ddas respond',
        error instanceof Error ? error.message : 'UNKNOWN',
      );
    return answer(
      { ok: false, message: reason ?? 'Belum terkirim. Coba lagi nanti.' },
      reason ? 400 : 503,
    );
  }
}
