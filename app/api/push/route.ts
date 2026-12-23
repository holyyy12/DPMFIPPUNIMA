import { z } from 'zod';
import { ddasTrackingSchema } from '@/lib/contracts/ddas';
import { pushKeys } from '@/lib/notifications/channels';
import { hmac } from '@/lib/security/crypto';
import { verifyAdminSession } from '@/lib/supabase/auth';
import { supabaseRpc } from '@/lib/supabase/rest';

const headers = { 'Cache-Control': 'private, no-store' };
const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().max(100), auth: z.string().max(40) }),
  receipt: ddasTrackingSchema.optional(),
});
const removeSchema = z.object({
  endpoint: z.string().url().max(1000),
  admin: z.boolean(),
});
const failed = (message: string, status: number) =>
  Response.json({ ok: false, message }, { status, headers });

export async function GET() {
  return Response.json({ key: pushKeys()?.publicKey ?? null }, { headers });
}

export async function POST(request: Request) {
  try {
    if (!pushKeys())
      return failed('Notifikasi perangkat belum diaktifkan di situs ini.', 503);
    const input = subscribeSchema.parse(await request.json());
    const device = {
      p_endpoint: input.endpoint,
      p_p256dh: input.keys.p256dh,
      p_auth: input.keys.auth,
    };
    if (input.receipt) {
      await supabaseRpc(
        'save_push_subscription',
        {
          ...device,
          p_ticket: input.receipt.ticket,
          p_secret_hash: await hmac(
            input.receipt.secret,
            process.env.DDAS_SECRET_PEPPER ?? '',
          ),
        },
        { noStore: true },
      );
    } else {
      const session = await verifyAdminSession();
      if (!session) return failed('Sesi admin diperlukan.', 403);
      await supabaseRpc('save_push_subscription', device, {
        accessToken: session.token,
        noStore: true,
      });
    }
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    return failed(
      code.includes('SUBSCRIPTION_LIMIT')
        ? 'Aspirasi ini sudah terhubung ke 5 perangkat.'
        : 'Notifikasi belum bisa diaktifkan. Coba lagi sebentar lagi.',
      400,
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const input = removeSchema.parse(await request.json());
    await supabaseRpc(
      'remove_push_subscription',
      { p_endpoint: input.endpoint, p_admin: input.admin },
      { noStore: true },
    );
    return Response.json({ ok: true }, { headers });
  } catch {
    return failed('Notifikasi belum bisa dimatikan. Coba lagi.', 400);
  }
}
