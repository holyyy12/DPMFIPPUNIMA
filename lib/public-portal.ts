export type PublicContent = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  body: unknown;
  status: string;
  featured?: boolean;
  content_type?: string;
  content_type_id?: string;
  unit_name?: string;
  organization_id?: string;
  organization_name?: string;
  published_at?: string;
  updated_at: string;
  seo?: Record<string, unknown>;
  featured_object_path?: string;
  featured_bucket?: string;
  progress_percent?: number;
  success_percent?: number;
  public_note?: string;
  progress_updated_at?: string;
};

export type PublicPortalSnapshot = {
  period: {
    id?: string;
    name?: string;
    slug?: string;
    startsAt?: string;
    endsAt?: string;
  };
  settings: Record<string, unknown>;
  contents: PublicContent[];
  ddas: {
    total: number;
    inProgress: number;
    followedUp: number;
    completed: number;
  };
  outcomes?: Array<{
    id: string;
    category?: string | null;
    title: string;
    summary: string;
    publishedAt: string;
  }>;
  surveys: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    opensAt?: string;
    closesAt?: string;
    responseCount: number;
  }>;
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    shortName?: string;
    description: string;
    websiteUrl?: string;
    contact?: Record<string, unknown>;
    sortOrder: number;
    members: Array<{
      id: string;
      name: string;
      position: string;
      sortOrder: number;
    }>;
  }>;
};

export const emptyPublicPortal: PublicPortalSnapshot = {
  period: {},
  settings: {},
  contents: [],
  ddas: { total: 0, inProgress: 0, followedUp: 0, completed: 0 },
  surveys: [],
  organizations: [],
};

// Older entries saved the team photo as a stand-in; that is not their photo.
const standIn = /^\/(fipp-campus|dpm-2026)/;

/** The entry's own photo, or an empty string when it has none. */
export function publicAssetUrl(item: PublicContent) {
  const attachments = (
    item.body as
      | {
          attachments?: Array<{
            publicUrl?: string;
            url?: string;
            mimeType?: string;
          }>;
        }
      | undefined
  )?.attachments;
  if (attachments) {
    const image = attachments.find(
      (m) =>
        m.mimeType?.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(m.url ?? m.publicUrl ?? ''),
    );
    const attached = image?.url ?? image?.publicUrl;
    return attached && /^https?:\/\//.test(attached) ? attached : '';
  }
  const direct = (item.seo as { program?: { image?: string } } | undefined)
    ?.program?.image;
  if (direct && !standIn.test(direct)) return direct;
  if (!item.featured_object_path) return '';
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  return base
    ? `${base}/storage/v1/object/public/${item.featured_bucket ?? 'public-media'}/${item.featured_object_path}`
    : '';
}

/** News in the given order, with the pinned item in front. */
export const newsOf = <
  T extends Pick<PublicContent, 'content_type' | 'featured'>,
>(
  contents: T[],
) => pinnedFirst(contents.filter((item) => item.content_type === 'berita'));

export const isPinned = (
  item: Pick<PublicContent, 'content_type' | 'featured'>,
) => item.content_type === 'berita' && item.featured === true;

export const pinnedFirst = <
  T extends Pick<PublicContent, 'content_type' | 'featured'>,
>(
  items: T[],
) => [...items].sort((a, b) => Number(isPinned(b)) - Number(isPinned(a)));

export function formatPublicDate(value?: string) {
  return value
    ? new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        // The server runs on UTC; without this it would print another day.
        timeZone: 'Asia/Makassar',
      }).format(new Date(value))
    : '—';
}
