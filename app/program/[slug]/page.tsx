import { ProgramDetailPage } from '@/components/v5-directories';
import { excerpt } from '@/lib/excerpt';
import { pageMetadata } from '@/lib/page-metadata';
import { publicSnapshot } from '@/lib/public-snapshot';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const data = await publicSnapshot().catch(() => null);
  if (!data) return {};
  const item = data.contents.find(
    (entry) => entry.content_type === 'program' && entry.slug === slug,
  );
  if (!item)
    return {
      title: 'Program tidak ditemukan | DPM FIPP UNIMA',
      robots: { index: false },
    };
  return pageMetadata(
    `/program/${item.slug}`,
    item.title,
    excerpt(item.summary) || 'Program kerja DPM FIPP UNIMA dan progresnya.',
  );
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <ProgramDetailPage slug={slug} />;
}
