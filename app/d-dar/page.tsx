import { DarPage } from '@/components/v5-directories';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/d-dar',
    'D-DAR: Arsip ORMAWA',
    'AD/ART, GBHK, GBHO, dan Konsideran Musyawarah dari setiap organisasi mahasiswa FIPP UNIMA.',
  );
export default function Page() {
  return <DarPage />;
}
