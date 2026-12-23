import { NextResponse, type NextRequest } from 'next/server';

import { contentSecurityPolicy } from './lib/content-security-policy';

/** Browsers say where a request comes from; other senders leave both headers out. */
function fromAnotherSite(request: NextRequest) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = request.headers.get('origin');
  if (!origin) return false;
  return (
    !URL.canParse(origin) ||
    new URL(origin).host !== request.headers.get('host')
  );
}

/** Only the two upload routes need a large body. */
const maxBody = (path: string) =>
  path === '/api/admin/media' || path === '/api/account'
    ? 21 * 1024 * 1024
    : 512 * 1024;

/** Answering here would cut the upload off halfway, which can stop a Node server. */
const refuse = (request: NextRequest, reason: 'asing' | 'besar') =>
  NextResponse.rewrite(new URL(`/api/ditolak/${reason}`, request.url));

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if (fromAnotherSite(request)) return refuse(request, 'asing');
    if (Number(request.headers.get('content-length') ?? 0) > maxBody(path))
      return refuse(request, 'besar');
  }
  const enforceAdminAuth = process.env.APP_ENV === 'production';
  if (
    enforceAdminAuth &&
    path.startsWith('/admin/') &&
    !path.startsWith('/admin/login') &&
    !path.startsWith('/admin/mfa') &&
    !request.cookies.get('dpm_admin_access')
  ) {
    return NextResponse.redirect(new URL('/admin/login', request.url));
  }
  const response = NextResponse.next();
  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  response.headers.set(
    'Referrer-Policy',
    path === '/ddas' || path.startsWith('/ddas/')
      ? 'no-referrer'
      : 'strict-origin-when-cross-origin',
  );
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=()',
  );
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('X-Request-ID', crypto.randomUUID());
  if (path.startsWith('/admin/') || path.startsWith('/api/ddas/')) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.svg|og.png).*)'],
};
