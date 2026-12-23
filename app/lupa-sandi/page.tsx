import { PasswordResetRequest } from '@/components/password-reset-request';

export const metadata = {
  title: 'Lupa kata sandi',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="admin-auth-page">
      <PasswordResetRequest />
    </main>
  );
}
