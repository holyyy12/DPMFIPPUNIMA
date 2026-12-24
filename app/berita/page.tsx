import { V4Publications } from '@/components/v4-public';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/berita',
    'Semua publikasi',
    'Berita, kajian, laporan DPM, dan arsip ORMAWA FIPP UNIMA dalam satu daftar.',
  );
export default function Publications() {
  return <V4Publications />;
}
