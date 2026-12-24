import { TracePage } from '@/components/v5-directories';
import { pageMetadata } from '@/lib/page-metadata';

export const generateMetadata = () =>
  pageMetadata(
    '/d-trace',
    'D-TRACE: Laporan dan surat resmi',
    'Baca dan unduh laporan serta surat resmi yang DPM FIPP UNIMA keluarkan.',
  );
export default function Page() {
  return <TracePage />;
}
