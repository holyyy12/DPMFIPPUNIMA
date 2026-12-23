/** The one public address used in links, the sitemap, and notification mail. */
export function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(
    /\/+$/,
    '',
  );
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (configured && !configured.includes('//localhost')) return configured;
  if (vercel) return `https://${vercel}`;
  return configured || 'https://dpmfippunima.vercel.app';
}
