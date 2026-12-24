import { SightPage } from '@/components/v5-directories';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/d-sight',
    'D-SIGHT: Berita, kajian, dan survei',
    'Baca kabar dan kajian DPM FIPP UNIMA, lalu isi survei yang sedang dibuka.',
  );
export default function Page() {
  return <SightPage />;
}
