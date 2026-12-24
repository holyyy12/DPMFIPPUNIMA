import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DPM FIPP UNIMA',
    short_name: 'DPM FIPP',
    description:
      'Kirim dan lacak aspirasi, baca berita, dan unduh dokumen DPM FIPP UNIMA',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f5ef',
    theme_color: '#0b5b43',
    lang: 'id',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
