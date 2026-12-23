import { z } from 'zod';
import {
  authRequest,
  isActiveAdminSession,
  startSession,
} from '@/lib/supabase/auth';

const password = z.string().min(8).max(256);
const schema = z.union([
  z.object({
    accessToken: z.string().min(20).max(8192),
    refreshToken: z.string().min(10).max(4096),
    password,
  }),
  z.object({ resetToken: z.string().min(20).max(512), password }),
]);
type Session = { accessToken: string; refreshToken: string };
const answer = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const expired =
  'Tautan ini sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.';

export async function POST(request: Request) {
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return answer(
      {
        ok: false,
        message: 'Tautan harus valid dan kata sandi sedikitnya 8 karakter.',
      },
      400,
    );
  try {
    let session: Session;
    if ('resetToken' in input.data) {
      // The emailed code works once and is exchanged only when the form is sent.
      const verified = await authRequest('verify', {
        method: 'POST',
        body: JSON.stringify({
          type: 'recovery',
          token_hash: input.data.resetToken,
        }),
      });
      if (!verified.ok) return answer({ ok: false, message: expired }, 401);
      const tokens = (await verified.json()) as {
        access_token: string;
        refresh_token: string;
      };
      session = {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
      };
    } else {
      session = {
        accessToken: input.data.accessToken,
        refreshToken: input.data.refreshToken,
      };
      const verified = await authRequest('user', {}, session.accessToken);
      if (!verified.ok) return answer({ ok: false, message: expired }, 401);
    }
    const saved = await authRequest(
      'user',
      {
        method: 'PUT',
        body: JSON.stringify({ password: input.data.password }),
      },
      session.accessToken,
    );
    if (!saved.ok)
      // The code is used up by now, so the same form continues with its session.
      return answer(
        {
          ok: false,
          session,
          message:
            'Kata sandi ditolak. Gunakan kombinasi yang lebih kuat dan berbeda dari sebelumnya.',
        },
        400,
      );
    // Whoever knew the old password is signed out.
    await authRequest(
      'logout?scope=others',
      { method: 'POST' },
      session.accessToken,
    ).catch(() => undefined);
    await startSession({
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
    });
    const admin = await isActiveAdminSession(session.accessToken).catch(
      () => false,
    );
    return answer({ ok: true, admin });
  } catch {
    return answer(
      { ok: false, message: 'Layanan akun belum tersedia. Coba kembali.' },
      503,
    );
  }
}
