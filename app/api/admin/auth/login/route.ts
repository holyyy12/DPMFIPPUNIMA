import { cookies } from 'next/headers';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  authCookieOptions,
  refreshCookieOptions,
  isActiveAdminSession,
} from '@/lib/supabase/auth';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { supabaseConfig } from '@/lib/supabase/rest';
import { z } from 'zod';

const schema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(256),
});
export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const [network, account] = await Promise.all([
      withinLimit(request, 'login_net'),
      withinLimit(request, 'login', input.email.toLowerCase()),
    ]);
    if (!network || !account)
      return Response.json(
        { ok: false, message: limitMessage('login') },
        { status: 429 },
      );
    const { url, anon } = supabaseConfig();
    const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anon, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      cache: 'no-store',
    });
    if (!response.ok)
      return Response.json(
        {
          ok: false,
          message:
            'Email atau kata sandi salah. Bila pernah masuk dengan Google, pakai Google lagi atau buat kata sandi baru.',
        },
        { status: 401 },
      );
    const result = (await response.json()) as {
      access_token: string;
      refresh_token: string;
    };
    if (!(await isActiveAdminSession(result.access_token))) {
      // Do not leave an Auth session behind for an inactive/unassigned account.
      await fetch(`${url}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: {
          apikey: anon,
          Authorization: `Bearer ${result.access_token}`,
        },
      });
      const jar = await cookies();
      jar.delete(ACCESS_COOKIE);
      jar.delete(REFRESH_COOKIE);
      return Response.json(
        {
          ok: false,
          message:
            'Akun ini belum punya akses admin. Mahasiswa log in dengan Google lewat tombol Log In di halaman depan.',
        },
        { status: 403 },
      );
    }
    const jar = await cookies();
    jar.set(ACCESS_COOKIE, result.access_token, authCookieOptions);
    jar.set(REFRESH_COOKIE, result.refresh_token, refreshCookieOptions);
    return Response.json({
      ok: true,
    });
  } catch (error) {
    const unavailable =
      error instanceof Error &&
      error.message.includes('BACKEND_NOT_CONFIGURED');
    return Response.json(
      {
        ok: false,
        message: unavailable
          ? 'Layanan masuk sedang tidak tersedia. Coba lagi nanti.'
          : 'Permintaan login tidak valid.',
      },
      { status: unavailable ? 503 : 400 },
    );
  }
}
