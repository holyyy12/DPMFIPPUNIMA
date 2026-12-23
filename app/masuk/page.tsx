import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MemberAuth } from '@/components/member-auth';
import { localPath } from '@/lib/account';
import { googleEnabled } from '@/lib/google-login';
import { verifySession } from '@/lib/supabase/auth';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Log In | DPM FIPP UNIMA',
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ kembali?: string; gagal?: string }>;
}) {
  const { kembali, gagal } = await searchParams;
  const back = localPath(kembali);
  if (await verifySession().catch(() => null)) redirect(back);
  return (
    <main className="admin-auth-page">
      <Link className="admin-auth-back" href="/">
        ← Kembali ke halaman depan
      </Link>
      <MemberAuth
        back={back}
        google={await googleEnabled()}
        failed={Boolean(gagal)}
      />
    </main>
  );
}
