import { avatarUrl, type Account } from '@/lib/account';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { verifySession } from '@/lib/supabase/auth';
import { supabaseConfig, supabaseRpc } from '@/lib/supabase/rest';

const answer = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
const MAX_PHOTO = 512 * 1024;

/** Reads the picture type from its first bytes, not from its name. */
function photoType(bytes: Uint8Array) {
  const text = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to));
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP')
    return ['webp', 'image/webp'] as const;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return ['jpg', 'image/jpeg'] as const;
  if (text(1, 4) === 'PNG') return ['png', 'image/png'] as const;
  return null;
}
async function read(token: string) {
  return supabaseRpc<Account | null>(
    'my_account',
    {},
    { accessToken: token, noStore: true },
  );
}

export async function GET() {
  try {
    const session = await verifySession();
    const data = session && (await read(session.token));
    return answer({
      ok: true,
      data: data && { ...data, avatar: avatarUrl(data.avatar) },
    });
  } catch {
    return answer({ ok: false, message: 'Akun belum bisa dimuat.' }, 503);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await verifySession();
    const current = session && (await read(session.token));
    if (!session || !current)
      return answer({ ok: false, message: 'Log in dulu.' }, 401);
    if (!(await withinLimit(request, 'account', session.user.id)))
      return answer({ ok: false, message: limitMessage('account') }, 429);
    const form = await request.formData();
    const typed = form.get('name');
    const name = typeof typed === 'string' ? typed.trim() : '';
    if (name.length < 2 || name.length > 60)
      return answer({ ok: false, message: 'Tulis nama 2–60 huruf.' }, 400);
    const { url, anon } = supabaseConfig();
    const storage = (
      path: string,
      method: string,
      body?: BodyInit,
      type?: string,
    ) =>
      fetch(`${url}/storage/v1/object/avatars/${path}`, {
        method,
        headers: {
          apikey: anon,
          Authorization: `Bearer ${session.token}`,
          ...(type && { 'Content-Type': type }),
        },
        body,
      });
    const photo = form.get('photo');
    let avatar = form.get('removePhoto') === 'yes' ? null : current.avatar;
    let uploaded: string | undefined;
    if (photo instanceof File && photo.size) {
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const type = photoType(bytes);
      if (!type || bytes.length > MAX_PHOTO)
        return answer(
          { ok: false, message: 'Pakai foto JPG, PNG, atau WebP lain.' },
          400,
        );
      uploaded = `${session.user.id}/${crypto.randomUUID()}.${type[0]}`;
      const stored = await storage(uploaded, 'POST', bytes, type[1]);
      if (!stored.ok) throw new Error(`AVATAR_${stored.status}`);
      avatar = uploaded;
    }
    try {
      const unused = await supabaseRpc<string | null>(
        'save_my_account',
        { p_name: name, p_avatar: avatar },
        { accessToken: session.token, noStore: true },
      );
      if (unused) await storage(unused, 'DELETE').catch(() => undefined);
    } catch (error) {
      if (uploaded) await storage(uploaded, 'DELETE').catch(() => undefined);
      throw error;
    }
    const data = await read(session.token);
    return answer({
      ok: true,
      message: 'Profil tersimpan.',
      data: data && { ...data, avatar: avatarUrl(data.avatar) },
    });
  } catch (error) {
    console.error(
      'save account',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return answer(
      { ok: false, message: 'Profil belum tersimpan. Coba lagi.' },
      503,
    );
  }
}
