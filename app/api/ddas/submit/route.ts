import { ddasSubmissionSchema } from '@/lib/contracts/ddas';
import { deliverPending } from '@/lib/notifications/deliver';
import { deriveReceipt, encrypt, hmac } from '@/lib/security/crypto';
import { limitMessage, withinLimit } from '@/lib/security/request-limit';
import { visitorRpc } from '@/lib/supabase/rest';
import { z } from 'zod';

const jsonHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    if (!request.headers.get('content-type')?.includes('application/json'))
      return Response.json(
        {
          ok: false,
          code: 'INVALID_REQUEST',
          message: 'Permintaan tidak dapat diproses.',
          requestId,
        },
        { status: 415, headers: jsonHeaders },
      );
    const input = ddasSubmissionSchema.parse(await request.json());
    if (input.website)
      return Response.json(
        { ok: true, data: null, requestId },
        { status: 202, headers: jsonHeaders },
      );
    if (!(await withinLimit(request, 'ddas')))
      return Response.json(
        { ok: false, message: limitMessage('ddas'), requestId },
        { status: 429, headers: jsonHeaders },
      );
    const pepper = process.env.DDAS_SECRET_PEPPER;
    const encryptionKey = process.env.ENCRYPTION_KEY_CURRENT;
    if (
      !pepper ||
      !encryptionKey ||
      pepper.includes('SET_IN_') ||
      encryptionKey.includes('SET_IN_')
    )
      throw new Error('BACKEND_NOT_CONFIGURED');
    const receipt = await deriveReceipt(input.idempotencyKey, pepper);
    const secretHash = await hmac(receipt.secret, pepper);
    const bodyCiphertext = await encrypt(
      JSON.stringify({
        category: input.category,
        body: input.body,
        submissionMode: input.submissionMode,
        anonymityReason: input.anonymityReason,
        attachments: input.attachments,
      }),
      encryptionKey,
    );
    const contactValue = JSON.stringify({
      email: input.email?.toLowerCase() || null,
      whatsapp: input.whatsapp || null,
    });
    const contactCiphertext =
      input.email || input.whatsapp
        ? await encrypt(contactValue, encryptionKey)
        : null;
    const contactHash =
      input.email || input.whatsapp ? await hmac(contactValue, pepper) : null;
    await visitorRpc<Array<{ ticket: string; created: boolean }>>(
      'submit_ddas',
      {
        p_ticket: receipt.ticket,
        p_tracking_secret_hash: secretHash,
        p_subject: input.subject,
        p_body_ciphertext: bodyCiphertext,
        p_idempotency_key: input.idempotencyKey,
        p_contact_ciphertext: contactCiphertext,
        p_contact_hash: contactHash,
        p_consent_at: new Date().toISOString(),
        p_notification_opt_in: input.notificationOptIn && Boolean(input.email),
        p_request_id: requestId,
        p_category: input.category,
      },
    );
    await deliverPending();
    return Response.json(
      { ok: true, data: receipt, requestId },
      { status: 201, headers: jsonHeaders },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      const labels: Record<string, string> = {
        category: 'Kategori',
        email: 'Email',
        whatsapp: 'Nomor WhatsApp',
        subject: 'Judul',
        body: 'Isi aspirasi',
        consent: 'Persetujuan',
        attachments: 'Lampiran',
      };
      const field = String(error.issues[0]?.path[0] ?? '');
      return Response.json(
        {
          ok: false,
          message: `${labels[field] ?? 'Isian'} belum valid. Kontak boleh dikosongkan; jika diisi, gunakan email lengkap atau nomor WhatsApp 8–15 digit.`,
          requestId,
        },
        { status: 400, headers: jsonHeaders },
      );
    }
    const unavailable =
      error instanceof Error &&
      error.message.includes('BACKEND_NOT_CONFIGURED');
    return Response.json(
      {
        ok: false,
        code: unavailable ? 'SERVICE_UNAVAILABLE' : 'INVALID_REQUEST',
        message: unavailable
          ? 'Layanan aspirasi sedang tidak tersedia. Simpan tulisan Anda dan coba lagi nanti.'
          : 'Aspirasi belum tersimpan. Isian Anda masih ada, coba kirim lagi beberapa saat lagi.',
        requestId,
      },
      { status: unavailable ? 503 : 400, headers: jsonHeaders },
    );
  }
}
