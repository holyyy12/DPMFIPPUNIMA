import type { Metadata } from 'next';
import { V4PublicationDetail } from '@/components/v4-public';
import { publicAssetUrl } from '@/lib/public-portal';
import { publicSnapshot, siteSharePhoto } from '@/lib/public-snapshot';
import { excerpt } from '@/lib/excerpt';

type Props = { params: Promise<{ slug: string }> };

/** A shared link shows the title, opening words and photo of its own article. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await publicSnapshot().catch(() => null);
  if (!data) return {};
  const article = data.contents.find((item) => item.slug === slug);
  if (!article)
    return {
      title: 'Publikasi tidak ditemukan | DPM FIPP UNIMA',
      robots: { index: false },
    };
  const photo = publicAssetUrl(article);
  const { title } = article;
  const description = excerpt(article.summary);
  const images = [
    { url: photo || siteSharePhoto(data.settings), alt: photo ? title : '' },
  ];
  return {
    title: `${title} | DPM FIPP UNIMA`,
    description,
    openGraph: {
      title,
      description,
      images,
      url: `/berita/${article.slug}`,
      siteName: 'DPM FIPP UNIMA',
      locale: 'id_ID',
      type: 'article',
      publishedTime: article.published_at,
    },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export default async function PublicationDetail({ params }: Props) {
  const { slug } = await params;
  return <V4PublicationDetail slug={slug} />;
}
