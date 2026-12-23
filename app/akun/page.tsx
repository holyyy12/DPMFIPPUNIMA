import { AccountSettings } from '@/components/account-settings';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata = {
  title: 'Akun saya | DPM FIPP UNIMA',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="v5-public">
      <PublicHeader />
      <AccountSettings />
      <PublicFooter />
    </main>
  );
}
