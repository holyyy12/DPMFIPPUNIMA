import { OrmawaDirectory } from '@/components/v5-directories';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/ormawa',
    'Organisasi mahasiswa FIPP',
    'Daftar organisasi mahasiswa FIPP UNIMA beserta pengurus dan program kerjanya.',
  );
export default function Page() {
  return <OrmawaDirectory />;
}
