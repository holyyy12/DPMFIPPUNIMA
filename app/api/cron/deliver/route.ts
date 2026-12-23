import { deliverPending } from '@/lib/notifications/deliver';

/** Sends the morning reminder and anything an earlier request left behind. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  if (
    !secret ||
    secret.includes('SET_IN_') ||
    request.headers.get('authorization') !== `Bearer ${secret}`
  )
    return Response.json({ ok: false }, { status: 401 });
  await deliverPending();
  return Response.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
