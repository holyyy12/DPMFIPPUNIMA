import type { PublicPortalSnapshot } from './public-portal';
import { supabaseRequest } from './supabase/rest';

/**
 * The public data for one page. The title, the layout and the page all ask
 * for it; because it is a GET, those become one request to the database.
 */
export const publicSnapshot = () =>
  supabaseRequest<PublicPortalSnapshot>(
    '/rest/v1/rpc/get_public_portal_snapshot',
    {},
    { noStore: true },
  );

/** The picture shown when a link to the site is shared. */
export function siteSharePhoto(settings?: Record<string, unknown>) {
  const home = settings?.['site.home'] as
    | { socialPreview?: string }
    | undefined;
  // Older saved settings still name a picture that was never uploaded.
  const saved = home?.socialPreview;
  return saved && saved !== '/og.png' ? saved : '/dpm-2026-2027-crop.webp';
}
