import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sites } from '@openai/sites-vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { nitro } from 'nitro/vite';
import vinext from 'vinext';
import { defineConfig } from 'vite';
import hostingConfig from './.openai/hosting.json';
import { keepOnlyFoundAssets } from './lib/asset-routes';

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  '00000000-0000-4000-8000-000000000000';

const { d1, r2 } = hostingConfig;

const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === 'seatbelt';

const isVercel = process.env.VERCEL === '1';

const localBindingConfig = {
  main: 'vinext/server/fetch-handler',
  compatibility_flags: ['nodejs_compat'],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: 'site-creator-d1',
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: 'site-creator-r2',
        },
      ]
    : [],
};

// Files the PDF reader fetches while it runs: fonts, character maps, and the
// decoders for scanned pages. Copied so they always match the installed version.
function copyPdfAssets() {
  const from = fileURLToPath(
    new URL('./node_modules/pdfjs-dist/', import.meta.url),
  );
  const to = fileURLToPath(new URL('./public/pdfjs/', import.meta.url));
  for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs'])
    cpSync(from + folder, to + folder, { recursive: true, dereference: true });
}

export default defineConfig(async () => {
  copyPdfAssets();
  process.env.WRANGLER_WRITE_LOGS ??= 'false';
  process.env.WRANGLER_LOG_PATH ??= '.wrangler/logs';
  process.env.MINIFLARE_REGISTRY_PATH ??= '.wrangler/registry';

  const plugins = [];

  if (isVercel) {
    plugins.push(
      tailwindcss(),
      vinext(),
      nitro({
        preset: 'vercel',
        modules: [
          (app) => {
            // Runs after the preset has written its own routes.
            app.hooks.hook('compiled', () => {
              const file = resolve(app.options.output.dir, 'config.json');
              const config = JSON.parse(readFileSync(file, 'utf8'));
              config.routes = keepOnlyFoundAssets(config.routes);
              writeFileSync(file, JSON.stringify(config, null, 2));
            });
          },
        ],
        vercel: {
          // Singapore: next to the database and the closest to the readers.
          functions: { regions: ['sin1'] },
          config: {
            version: 3,
            // Just after the database writes its reminder at 08.00 WITA.
            crons: [{ path: '/api/cron/deliver', schedule: '5 0 * * 1-5' }],
          },
        },
      }),
    );
  } else {
    const { cloudflare } = await import('@cloudflare/vite-plugin');

    plugins.push(
      tailwindcss(),
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: {
          name: 'rsc',
          childEnvironments: ['ssr'],
        },
        config: localBindingConfig,
      }),
    );
  }

  return {
    server: isCodexSeatbeltSandbox
      ? {
          watch: {
            useFsEvents: false,
            usePolling: true,
          },
        }
      : undefined,

    plugins,
  };
});
