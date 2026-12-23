import Link from 'next/link';
import { AdminLoginForm } from '@/components/admin-login-form';
import { googleEnabled } from '@/lib/google-login';

export const dynamic = 'force-dynamic';
export default async function Page() {
  return (
    <main className="admin-auth-page">
      <Link className="admin-auth-back" href="/">
        ← Kembali ke portal publik
      </Link>
      <AdminLoginForm google={await googleEnabled()} />
    </main>
  );
}
