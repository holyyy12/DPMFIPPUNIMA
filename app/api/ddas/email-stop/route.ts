import { z } from 'zod';
import { serviceKey } from '@/lib/notifications/channels';
import { stopToken } from '@/lib/notifications/deliver';
import { supabaseRpc } from '@/lib/supabase/rest';

const page = (title: string, content: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font:16px/1.6 system-ui;max-width:28rem;margin:15vh auto;padding:0 24px;color:#1d2723"><h1 style="font-size:22px">${title}</h1>${content}<p><a href="/ddas" style="color:#0b5b43">Kembali ke D-DAS</a></p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
const invalid = () =>
  page(
    'Tautan tidak berlaku',
    '<p>Buka tautan dari email terbaru Anda.</p>',
    400,
  );

async function contactFrom(request: Request) {
  const query = new URL(request.url).searchParams;
  const id = z.string().uuid().safeParse(query.get('k'));
  if (!id.success || !process.env.DDAS_SECRET_PEPPER) return null;
  return query.get('t') === (await stopToken(id.data)) ? id.data : null;
}

// Mail scanners open links by themselves, so opening the link only asks.
export async function GET(request: Request) {
  if (!(await contactFrom(request))) return invalid();
  return page(
    'Berhenti menerima email?',
    '<p>Perkembangan aspirasi tetap bisa dilihat dengan nomor tiket dan kode pelacakan.</p><form method="post"><button style="font:inherit;padding:8px 16px;border:0;border-radius:8px;background:#0b5b43;color:#fff">Ya, berhenti</button></form>',
  );
}

export async function POST(request: Request) {
  const contact = await contactFrom(request);
  if (!contact) return invalid();
  try {
    await supabaseRpc(
      'stop_reporter_email',
      { p_contact: contact },
      { accessToken: serviceKey(), noStore: true },
    );
  } catch {
    return page('Belum berhasil', '<p>Coba lagi beberapa saat lagi.</p>', 503);
  }
  return page(
    'Email dihentikan',
    '<p>Kami tidak akan mengirim email lagi untuk aspirasi ini.</p>',
  );
}
