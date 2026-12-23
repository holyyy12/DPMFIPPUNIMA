import type { MetadataRoute } from 'next';
import type { PublicPortalSnapshot } from '@/lib/public-portal';
import { siteOrigin } from '@/lib/site';
import { supabaseRpc } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

const pages = [
  '',
  '/tentang',
  '/program',
  '/ddas',
  '/d-sight',
  '/d-trace',
  '/d-dar',
  '/ormawa',
  '/berita',
  '/kontak',
  '/kebijakan/privasi',
  '/kebijakan/komentar',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  // Only pages that are really published. Without data the fixed pages remain.
  const data = await supabaseRpc<PublicPortalSnapshot>(
    'get_public_portal_snapshot',
    {},
    { noStore: true },
  ).catch(() => null);
  return [
    ...pages.map((path) => ({
      url: origin + path,
      priority: path === '' ? 1 : 0.7,
    })),
    ...(data?.contents ?? [])
      .filter((item) =>
        ['berita', 'd-sight', 'program'].includes(item.content_type ?? ''),
      )
      .map((item) => ({
        url: `${origin}/${item.content_type === 'program' ? 'program' : 'berita'}/${item.slug}`,
        lastModified: item.updated_at,
        priority: 0.6,
      })),
    ...(data?.organizations ?? []).map((item) => ({
      url: `${origin}/ormawa/${item.slug}`,
      priority: 0.6,
    })),
  ];
}
