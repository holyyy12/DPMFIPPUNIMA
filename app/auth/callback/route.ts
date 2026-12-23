import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { localPath } from '@/lib/account';
import { LOGIN_COOKIE } from '@/lib/google-login';
import { authRequest, startSession } from '@/lib/supabase/auth';

/** Finishes a Google login that this browser started itself. */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const failed = () =>
    NextResponse.redirect(new URL('/masuk?gagal=google', origin));
  const code = searchParams.get('code');
  const jar = await cookies();
  const [verifier, back] = (jar.get(LOGIN_COOKIE)?.value ?? '').split('.');
  jar.delete(LOGIN_COOKIE);
  if (!code || !verifier) return failed();
  try {
    const response = await authRequest('token?grant_type=pkce', {
      method: 'POST',
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    if (!response.ok) return failed();
    await startSession(await response.json());
    return NextResponse.redirect(
      new URL(localPath(decodeURIComponent(back ?? '')), origin),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return failed();
  }
}
