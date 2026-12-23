import { AccountRegistration } from '@/components/account-registration';

export const metadata = {
  title: 'Daftar akun pengurus',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="admin-auth-page">
      <AccountRegistration />
    </main>
  );
}
