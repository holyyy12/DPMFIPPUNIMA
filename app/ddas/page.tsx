import { V4Ddas } from '@/components/v4-public';
import { emailSender } from '@/lib/notifications/channels';

export const dynamic = 'force-dynamic';

export default function Ddas() {
  return <V4Ddas emailUpdates={Boolean(emailSender())} />;
}
