import { ProgramsPage } from '@/components/v5-directories';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/program',
    'Program kerja',
    'Kegiatan yang DPM FIPP UNIMA kerjakan beserta progresnya.',
  );
export default function Page() {
  return <ProgramsPage />;
}
