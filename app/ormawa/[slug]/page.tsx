import { OrmawaProfile } from '@/components/v5-directories';
import { excerpt } from '@/lib/excerpt';
import { pageMetadata } from '@/lib/page-metadata';
import { publicSnapshot } from '@/lib/public-snapshot';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const data = await publicSnapshot().catch(() => null);
  if (!data) return {};
  const item = data.organizations.find((unit) => unit.slug === slug);
  if (!item)
    return {
      title: 'ORMAWA tidak ditemukan | DPM FIPP UNIMA',
      robots: { index: false },
    };
  return pageMetadata(
    `/ormawa/${item.slug}`,
    item.shortName || item.name,
    excerpt(item.description) ||
      `Pengurus, program kerja, dan galeri ${item.name}.`,
  );
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <OrmawaProfile slug={slug} />;
}
