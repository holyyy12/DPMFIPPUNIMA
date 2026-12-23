type Route = {
  src?: string;
  handle?: string;
  status?: number;
  headers?: Record<string, string>;
  [key: string]: unknown;
};

const ASSETS = '/_next/static/(.*)';

/**
 * Only files that exist may be kept for a year. The generated rule also marked
 * a missing file that way, so a visitor who arrived while a new version was
 * being installed could keep seeing pages without styles.
 */
export function keepOnlyFoundAssets(routes: Route[]): Route[] {
  const rest = routes.filter((route) => route.src !== ASSETS);
  const files = rest.findIndex((route) => route.handle === 'filesystem');
  if (files < 0) throw new Error('Hosting routes have no filesystem step.');
  return [
    ...rest.slice(0, files + 1),
    { src: ASSETS, status: 404, headers: { 'cache-control': 'no-store' } },
    ...rest.slice(files + 1),
    { handle: 'hit' },
    {
      src: ASSETS,
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
  ];
}
