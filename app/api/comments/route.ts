import { avatarUrl } from '@/lib/account';
import {
  commentCreateSchema,
  commentDeleteSchema,
} from '@/lib/contracts/comments';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { verifySession } from '@/lib/supabase/auth';
import { supabaseRpc } from '@/lib/supabase/rest';

const answer = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
type Row = {
  id: string;
  parent_id: string | null;
  depth: number;
  display_name: string | null;
  avatar: string | null;
  body: string;
  published_at: string | null;
  delete_tombstone: boolean;
  mine: boolean;
};

export async function GET(request: Request) {
  const threadKey = new URL(request.url).searchParams.get('threadKey') ?? '';
  if (!/^publication:[a-z0-9-]{3,160}$/.test(threadKey))
    return answer({ ok: false, message: 'Ruang diskusi tidak valid.' }, 400);
  try {
    // Reading needs no account. A signed-in reader also learns which are theirs.
    const session = await verifySession().catch(() => null);
    const rows = await supabaseRpc<Row[]>(
      'list_comments',
      { p_thread_key: threadKey },
      { accessToken: session?.token, noStore: true },
    );
    return answer({
      ok: true,
      data: rows.map((row) => ({ ...row, avatar: avatarUrl(row.avatar) })),
    });
  } catch {
    return answer({ ok: false, message: 'Diskusi belum dapat dimuat.' }, 503);
  }
}

const reasons: Record<string, string> = {
  COMMENT_LIMIT: limitMessage('comment'),
  LOGIN_REQUIRED: 'Akun Anda sedang tidak aktif. Hubungi DPM.',
  COMMENT_PARENT_INVALID: 'Komentar ini tidak bisa dibalas lagi.',
  COMMENT_THREAD_UNAVAILABLE: 'Komentar di tulisan ini sedang ditutup.',
  COMMENT_INVALID: 'Tulis komentar 2–4000 huruf.',
};

export async function POST(request: Request) {
  const input = commentCreateSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return answer({ ok: false, message: reasons.COMMENT_INVALID }, 400);
  try {
    const session = await verifySession();
    if (!session)
      return answer(
        { ok: false, message: 'Log in dulu untuk berkomentar.' },
        401,
      );
    if (!(await withinLimit(request, 'comment', session.user.id)))
      return answer({ ok: false, message: limitMessage('comment') }, 429);
    const { threadKey, parentId, anonymous, body } = input.data;
    await supabaseRpc<string>(
      'create_comment',
      {
        p_thread_key: threadKey,
        p_body: body,
        p_anonymous: anonymous,
        p_parent_id: parentId ?? null,
      },
      { accessToken: session.token, noStore: true },
    );
    return answer({ ok: true, message: 'Komentar Anda sudah tampil.' }, 201);
  } catch (error) {
    const reason = error instanceof Error ? reasons[error.message] : undefined;
    return answer(
      { ok: false, message: reason ?? 'Komentar belum terkirim. Coba lagi.' },
      reason ? 400 : 503,
    );
  }
}

/** Members remove their own comments. The database checks whose it is. */
export async function DELETE(request: Request) {
  const input = commentDeleteSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return answer({ ok: false, message: 'Komentar tidak ditemukan.' }, 400);
  try {
    const session = await verifySession();
    if (!session) return answer({ ok: false, message: 'Log in dulu.' }, 401);
    const deleted = await supabaseRpc<boolean>(
      'delete_own_comment',
      { p_comment_id: input.data.commentId },
      { accessToken: session.token, noStore: true },
    );
    return deleted
      ? answer({ ok: true, message: 'Komentar dihapus.' })
      : answer({ ok: false, message: 'Komentar ini bukan milik Anda.' }, 404);
  } catch {
    return answer(
      { ok: false, message: 'Komentar belum terhapus. Coba lagi.' },
      503,
    );
  }
}
