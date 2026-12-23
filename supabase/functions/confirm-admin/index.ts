export {};
declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};
const reply = (status: number, message: string, email?: string) =>
  Response.json(
    { ok: status === 200, message, email },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
const reasons: Record<string, string> = {
  not_found: 'Pendaftaran ini sudah diputuskan. Muat ulang halaman.',
  invalid_role: 'Pilih peran yang aktif.',
  invalid_unit: 'Pilih unit DPM yang aktif.',
  invalid_ormawa_unit: 'Pilih ORMAWA yang aktif.',
  ormawa_role_required: 'ORMAWA hanya bisa dipilih untuk peran ORMAWA.',
  email_exists: 'Email ini sudah punya akun. Tolak saja pendaftarannya.',
  rate_limit: 'Tunggu satu menit sebelum mencoba lagi.',
};

/** Turns one waiting registration into an account, for a Super Admin only. */
Deno.serve(async (request) => {
  if (request.method !== 'POST') return reply(405, 'Metode tidak didukung.');
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const call = (
    path: string,
    body: unknown,
    headers: Record<string, string> = {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
    },
    method = 'POST',
  ) =>
    fetch(`${url}${path}`, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const input = (await request.json()) as Record<string, unknown>;
    if (typeof input.id !== 'string' || typeof input.roleKey !== 'string')
      return reply(400, 'Pilih pendaftaran dan perannya.');
    // The database checks the caller's own session, not this service.
    const prepared = await call(
      '/rest/v1/rpc/confirm_admin_registration',
      {
        p_id: input.id,
        p_role: input.roleKey,
        p_unit: input.unitId || null,
        p_ormawa_unit: input.ormawaUnitId || null,
      },
      {
        apikey: anon,
        Authorization: request.headers.get('Authorization') ?? '',
      },
    );
    if (!prepared.ok)
      return reply(403, 'Hanya Super Admin yang bisa mengonfirmasi akun.');
    const account = (await prepared.json()) as {
      ok: boolean;
      code?: string;
      done?: boolean;
      id: string;
      email: string;
      name: string;
    };
    if (!account.ok)
      return reply(
        400,
        reasons[account.code ?? ''] ?? 'Periksa peran dan unitnya.',
      );
    // A member already has an account, so the database only added the role.
    if (account.done) return reply(200, 'Akses admin sudah aktif.', account.email);
    const stored = await call('/rest/v1/rpc/admin_registration_hash', {
      p_id: input.id,
    });
    const passwordHash = stored.ok ? await stored.json() : null;
    const created = passwordHash
      ? await call('/auth/v1/admin/users', {
          email: account.email,
          password_hash: passwordHash,
          email_confirm: true,
          user_metadata: { display_name: account.name },
        })
      : null;
    const user = created?.ok
      ? ((await created.json()) as { id: string })
      : null;
    const finished = await call('/rest/v1/rpc/finish_admin_registration', {
      p_id: input.id,
      p_invite: account.id,
      p_user: user?.id ?? null,
    });
    if (!user) return reply(502, 'Akun belum berhasil dibuat. Coba lagi.');
    if (!finished.ok) {
      // Without its role the account is useless and would block another try.
      await call(`/auth/v1/admin/users/${user.id}`, {}, undefined, 'DELETE');
      return reply(502, 'Peran belum tersimpan. Coba lagi satu menit lagi.');
    }
    return reply(200, 'Akun sudah aktif.', account.email);
  } catch {
    return reply(503, 'Layanan akun belum merespons. Muat ulang, lalu coba.');
  }
});
