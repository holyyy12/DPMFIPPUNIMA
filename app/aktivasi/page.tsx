import { InvitationActivation } from '@/components/invitation-activation';
export const metadata = {
  title: 'Kata sandi akun | DPM FIPP UNIMA',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
export default function Page() {
  return (
    <main className="admin-auth-page">
      <InvitationActivation />
    </main>
  );
}
