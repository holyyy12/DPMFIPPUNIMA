import { ddasStatus } from '@/lib/labels';
import { decrypt, hmac } from '@/lib/security/crypto';
import { siteOrigin } from '@/lib/site';
import { supabaseRpc } from '@/lib/supabase/rest';
import { emailSender, pushKeys, serviceKey } from './channels';
import { sendMail } from './mail';
import { encryptPush, vapidAuthorization } from './webpush.mjs';

type Delivery = {
  id: string;
  type: 'push' | 'email';
  payload: Record<string, string>;
  endpoint: string | null;
  p256dh: string | null;
  auth_key: string | null;
  contact_ciphertext: string | null;
};
const service = <T>(name: string, payload: Record<string, unknown>) =>
  supabaseRpc<T>(name, payload, { accessToken: serviceKey(), noStore: true });

/** Signs the "stop emailing me" link, so it works for one contact only. */
export const stopToken = (contactId: string) =>
  hmac(`email-stop:${contactId}`, process.env.DDAS_SECRET_PEPPER ?? '');

async function sendPush(item: Delivery) {
  const keys = pushKeys();
  if (!keys || !item.endpoint || !item.p256dh || !item.auth_key) return 'gone';
  const { title, body, path } = item.payload;
  const response = await fetch(item.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(item.endpoint, {
        ...keys,
        subject: siteOrigin(),
      }),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
    },
    body: await encryptPush(JSON.stringify({ title, body, path }), {
      p256dh: item.p256dh,
      auth: item.auth_key,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404 || response.status === 410) return 'gone';
  if (!response.ok) throw new Error(`PUSH_${response.status}`);
  return 'done';
}

/** Says only that there is news. The aspiration itself never goes into mail. */
async function sendEmail(item: Delivery) {
  if (!item.contact_ciphertext) return 'done';
  const { email } = JSON.parse(
    await decrypt(
      item.contact_ciphertext,
      process.env.ENCRYPTION_KEY_CURRENT ?? '',
    ),
  ) as { email?: string | null };
  if (!email) return 'done';
  const origin = siteOrigin();
  const { ticket, state, contactId } = item.payload;
  const stop = `${origin}/api/ddas/email-stop?k=${contactId}&t=${await stopToken(contactId)}`;
  const received = state === 'received';
  const lines = [
    received
      ? 'Aspirasi Anda sudah kami terima.'
      : 'Ada perkembangan baru pada aspirasi Anda.',
    `Nomor tiket: ${ticket}`,
    `Status: ${ddasStatus(state)}`,
    `Lihat selengkapnya dengan nomor tiket dan kode pelacakan Anda di ${origin}/ddas#lacak-aspirasi`,
    'DPM tidak pernah meminta kode pelacakan lewat email.',
    `Berhenti menerima email ini: ${stop}`,
  ];
  await sendMail({
    to: email,
    subject: received
      ? 'Aspirasi Anda sudah diterima'
      : 'Kabar baru tentang aspirasi Anda',
    text: lines.join('\n\n'),
    headers: {
      'List-Unsubscribe': `<${stop}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
  return 'done';
}

async function deliver() {
  const types = [pushKeys() && 'push', emailSender() && 'email'].filter(
    Boolean,
  );
  if (!types.length) return;
  const items = await service<Delivery[]>('claim_deliveries', {
    p_types: types,
    p_limit: 30,
  });
  await Promise.all(
    items.map(async (item) => {
      let result = 'retry';
      let error: string | null = null;
      try {
        result = await (item.type === 'push'
          ? sendPush(item)
          : sendEmail(item));
      } catch (cause) {
        error = cause instanceof Error ? cause.message : 'UNKNOWN';
      }
      await service('finish_delivery', {
        p_id: item.id,
        p_result: result,
        p_error: error,
      });
    }),
  );
}

/**
 * Sends what is waiting in the queue. The request that caused the news waits a
 * few seconds at most; anything left over goes out with the next request.
 */
export async function deliverPending() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    deliver().catch((error) =>
      console.error(
        'notification delivery',
        error instanceof Error ? error.message : 'UNKNOWN',
      ),
    ),
    new Promise((resolve) => {
      timer = setTimeout(resolve, 4000);
    }),
  ]);
  clearTimeout(timer);
}
