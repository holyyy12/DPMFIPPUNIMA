import { V4About } from '@/components/v4-public';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/tentang',
    'Tentang DPM dan pengurus',
    'Profil, filosofi logo, dan susunan pengurus DPM FIPP UNIMA.',
  );
export default function About() {
  return <V4About />;
}
