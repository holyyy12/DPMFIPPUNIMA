import { serviceKey } from '@/lib/notifications/channels';
import { supabaseRequest } from '@/lib/supabase/rest';

/** Reads zero rows from a table only the server key may open. */
async function serverKey() {
  const accessToken = serviceKey();
  if (!accessToken) return 'missing';
  return supabaseRequest(
    '/rest/v1/jobs?select=id&limit=0',
    {},
    { accessToken, noStore: true },
  )
    .then(() => 'ready')
    .catch(() => 'rejected');
}

export async function GET() {
  const backendConfigured = Boolean(
    process.env.EXPECTED_SUPABASE_PROJECT_REF &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.EXPECTED_SUPABASE_PROJECT_REF.includes('YOUR_NEW_PROJECT'),
  );
  return Response.json(
    {
      status: 'ok',
      service: 'dpm-fipp-portal',
      backend: backendConfigured
        ? 'configured'
        : 'awaiting-greenfield-provisioning',
      serverKey: await serverKey(),
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
