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
    icons: [{ src: '/favicon-dpm.png', sizes: '297x340', type: 'image/png' }],
  };
}
