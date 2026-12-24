import { V4Ddas } from '@/components/v4-public';
import { emailSender } from '@/lib/notifications/channels';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/ddas',
    'D-DAS: Kirim dan lacak aspirasi',
    'Kirim keluhan atau usulan ke DPM FIPP UNIMA, boleh tanpa nama, lalu lacak perkembangannya dengan nomor tiket.',
  );

export const dynamic = 'force-dynamic';

export default function Ddas() {
  return <V4Ddas emailUpdates={Boolean(emailSender())} />;
}
