import { ddasTrackingSchema } from '@/lib/contracts/ddas';
import { decrypt, hmac } from '@/lib/security/crypto';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { visitorRpc } from '@/lib/supabase/rest';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = ddasTrackingSchema.parse(await request.json());
    if (!(await withinLimit(request, 'track')))
      return Response.json(
        { ok: false, message: limitMessage('track'), requestId },
        { status: 429, headers },
      );
    const pepper = process.env.DDAS_SECRET_PEPPER;
    if (!pepper || pepper.includes('SET_IN_'))
      throw new Error('BACKEND_NOT_CONFIGURED');
    const secretHash = await hmac(input.secret, pepper);
    const found = await visitorRpc<{
      status: string;
      submittedAt: string;
      timeline: Array<{ state: string; message: string; occurredAt: string }>;
      replies: Array<{ body: string; createdAt: string }>;
      canReply: boolean;
      canRate: boolean;
      rating: string | null;
    } | null>('track_ddas_case', {
      p_ticket: input.ticket,
      p_secret_hash: secretHash,
    });
    if (!found)
      return Response.json(
        {
          ok: false,
          code: 'NOT_VERIFIED',
          message:
            'Kode tidak dapat diverifikasi. Periksa kembali nomor tiket dan kode pelacakan.',
          requestId,
        },
        { status: 404, headers },
      );
    return Response.json(
      {
        ok: true,
        data: {
          ...found,
          ticket: input.ticket,
          replies: await Promise.all(
            found.replies.map(async (reply) => ({
              createdAt: reply.createdAt,
              body: await decrypt(
                reply.body,
                process.env.ENCRYPTION_KEY_CURRENT ?? '',
              ).catch(() => 'Balasan ini tidak bisa ditampilkan.'),
            })),
          ),
        },
        requestId,
      },
      { headers },
    );
  } catch (error) {
    const unavailable =
      error instanceof Error &&
      error.message.includes('BACKEND_NOT_CONFIGURED');
    return Response.json(
      {
        ok: false,
        code: unavailable ? 'SERVICE_UNAVAILABLE' : 'NOT_VERIFIED',
        message: unavailable
          ? 'Pelacakan sedang tidak tersedia. Coba lagi nanti.'
          : 'Kode tidak dapat diverifikasi. Periksa kembali nomor tiket dan kode pelacakan.',
        requestId,
      },
      { status: unavailable ? 503 : 404, headers },
    );
  }
}
