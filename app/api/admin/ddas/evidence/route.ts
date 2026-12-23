import { z } from 'zod';
import { decrypt } from '@/lib/security/crypto';
import { verifyAdminSession } from '@/lib/supabase/auth';
import { supabaseConfig, supabaseRpc } from '@/lib/supabase/rest';

type StoredFile = {
  id: string;
  path: string;
  name: string;
  type: string;
  size: number;
  by?: string | null;
};
type Evidence = {
  bodyCiphertext: string;
  contactCiphertext?: string | null;
  files: StoredFile[];
  staffFiles?: StoredFile[];
  replies?: Array<{ id: string; body: string; createdAt: string }>;
  notes?: Array<{
    id: string;
    body: string;
    by?: string | null;
    ormawa?: string | null;
    createdAt: string;
  }>;
};

const open = (value: string) =>
  decrypt(value, process.env.ENCRYPTION_KEY_CURRENT ?? '');

/** Notes written before they were encrypted are shown as they were stored. */
async function readNote(value: string) {
  if (!value.startsWith('v1.')) return value;
  return open(value).catch(
    () => 'Tulisan ini tidak bisa dibuka dengan kunci yang sekarang.',
  );
}

export async function GET(request: Request) {
  try {
    const session = await verifyAdminSession();
    if (!session) return Response.json({ ok: false }, { status: 403 });
    const caseId = z
      .string()
      .uuid()
      .parse(new URL(request.url).searchParams.get('caseId'));
    const data = await supabaseRpc<Evidence>(
      'admin_ddas_evidence',
      { p_case: caseId },
      { accessToken: session.token, noStore: true },
    );
    const { url, anon } = supabaseConfig();
    const sign = (bucket: string, items: StoredFile[]) =>
      Promise.all(
        items.map(async ({ path, ...file }) => {
          const response = await fetch(
            `${url}/storage/v1/object/sign/${bucket}/${path}`,
            {
              method: 'POST',
              headers: {
                apikey: anon,
                Authorization: `Bearer ${session.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ expiresIn: 900 }),
              cache: 'no-store',
            },
          );
          const signed = (await response.json()) as { signedURL?: string };
          return {
            ...file,
            url:
              response.ok && signed.signedURL
                ? `${url}/storage/v1${signed.signedURL}&download=${encodeURIComponent(file.name)}`
                : '',
          };
        }),
      );
    const readable = <T extends { body: string }>(items: T[] = []) =>
      Promise.all(
        items.map(async (item) => ({
          ...item,
          body: await readNote(item.body),
        })),
      );
    const [files, staffFiles, notes, replies] = await Promise.all([
      sign('ddas-evidence', data.files),
      sign('private-media', data.staffFiles ?? []),
      readable(data.notes),
      readable(data.replies),
    ]);
    let promised = 0;
    let body = '';
    let contact: { email?: string | null; whatsapp?: string | null } | null =
      null;
    try {
      const payload = JSON.parse(await open(data.bodyCiphertext));
      promised = payload.attachments?.length ?? 0;
      body = payload.body ?? '';
      if (data.contactCiphertext)
        contact = JSON.parse(await open(data.contactCiphertext));
    } catch {
      /* Old encryption key may not be configured on this host. */
    }
    return Response.json(
      {
        ok: true,
        files,
        staffFiles,
        notes,
        replies,
        body,
        contact,
        legacyMissing: Math.max(0, promised - files.length),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return Response.json(
      {
        ok: false,
        message:
          'Isi aspirasi belum bisa dibuka. Muat ulang halaman, atau minta akses ke DPM.',
      },
      { status: 403 },
    );
  }
}
