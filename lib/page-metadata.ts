import type { Metadata } from 'next';
import { publicSnapshot, siteSharePhoto } from './public-snapshot';

/**
 * Title, description and share card of one public page. The share card is
 * written out in full, because a page's card replaces the one of the site.
 */
export async function pageMetadata(
  path: string,
  title: string,
  description: string,
): Promise<Metadata> {
  const settings = (await publicSnapshot().catch(() => null))?.settings;
  const images = [{ url: siteSharePhoto(settings), alt: '' }];
  return {
    title: `${title} | DPM FIPP UNIMA`,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      images,
      url: path,
      siteName: 'DPM FIPP UNIMA',
      locale: 'id_ID',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
