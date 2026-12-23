import { cache } from 'react';
import type { PublicPortalSnapshot } from './public-portal';
import { supabaseRpc } from './supabase/rest';

/** The public data for one request, shared by the layout and the page. */
export const publicSnapshot = cache(() =>
  supabaseRpc<PublicPortalSnapshot>(
    'get_public_portal_snapshot',
    {},
    { noStore: true },
  ),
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
