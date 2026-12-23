import { hmac } from './crypto';
import { visitorRpc } from '@/lib/supabase/rest';

type Kind =
  | 'ddas'
  | 'reply'
  | 'comment'
  | 'report'
  | 'survey'
  | 'reset'
  | 'register'
  | 'login'
  | 'login_net'
  | 'track'
  | 'account';

const minutes = (kind: Kind) =>
  kind === 'reset' || kind === 'register' ? 60 : 10;
export const limitMessage = (kind: Kind) =>
  `Terlalu banyak kiriman dalam waktu singkat. Coba lagi sekitar ${minutes(kind)} menit lagi.`;

/** The hosting platform sets these headers itself, so a sender cannot fake them. */
function networkAddress(request: Request) {
  const { headers } = request;
  return (
    headers.get('x-vercel-forwarded-for') ??
    headers.get('cf-connecting-ip') ??
    headers.get('x-real-ip')
  )
    ?.split(',')[0]
    .trim();
}

/**
 * Counts one submission per network, or per given subject. The database only
 * gets a keyed hash that changes every day. When counting itself fails the
 * submission goes on, because losing an aspiration is worse than spam.
 */
export async function withinLimit(
  request: Request,
  kind: Kind,
  subject = networkAddress(request),
) {
  const pepper = process.env.DDAS_SECRET_PEPPER;
  if (!subject || !pepper) return true;
  try {
    const day = new Date().toISOString().slice(0, 10);
    return await visitorRpc<boolean>('allow_request', {
      p_kind: kind,
      p_hash: await hmac(`limit:${day}:${subject}`, pepper),
    });
  } catch (error) {
    console.error(
      'request limit',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return true;
  }
}
