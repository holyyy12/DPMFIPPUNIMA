import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { localPath } from '@/lib/account';
import {
  LOGIN_COOKIE,
  challenge,
  loginCookieOptions,
  newVerifier,
} from '@/lib/google-login';
import { supabaseConfig } from '@/lib/supabase/rest';

/** Sends the visitor to Google. Google returns them to /auth/callback. */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  try {
    const { url } = supabaseConfig();
    const verifier = newVerifier();
    const back = localPath(searchParams.get('kembali'));
    (await cookies()).set(
      LOGIN_COOKIE,
      `${verifier}.${encodeURIComponent(back)}`,
      loginCookieOptions,
    );
    const target = new URL(`${url}/auth/v1/authorize`);
    target.search = new URLSearchParams({
      provider: 'google',
      redirect_to: `${origin}/auth/callback`,
      code_challenge: await challenge(verifier),
      code_challenge_method: 's256',
    }).toString();
    return NextResponse.redirect(target, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.redirect(new URL('/masuk?gagal=google', origin));
  }
}
