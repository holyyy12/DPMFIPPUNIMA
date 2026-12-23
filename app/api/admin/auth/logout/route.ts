import { cookies } from 'next/headers';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  authRequest,
} from '@/lib/supabase/auth';

export async function POST() {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  // The cookies go either way; this also ends the session at the server.
  if (token)
    await authRequest('logout?scope=local', { method: 'POST' }, token).catch(
      () => undefined,
    );
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  return Response.json({ ok: true });
}
