import type { Metadata } from 'next';
import { Bricolage_Grotesque, Geist } from 'next/font/google';
import './globals.css';
import './feature-repairs.css';
import './refresh.css';
import './motion.css';
import { MotionStage } from '@/components/motion';
import { PublicPortalProvider } from '@/components/use-public-portal';
import { siteOrigin } from '@/lib/site';
import { publicSnapshot, siteSharePhoto } from '@/lib/public-snapshot';

const geist = Geist({ variable: '--font-body', subsets: ['latin'] });
const display = Bricolage_Grotesque({
  variable: '--font-display',
  subsets: ['latin'],
});

export async function generateMetadata(): Promise<Metadata> {
  // Without data, as during a build, the bundled pictures are used.
  const settings = (await publicSnapshot().catch(() => null))?.settings;
  const home = settings?.['site.home'] as { favicon?: string } | undefined;
  const preview = siteSharePhoto(settings);
  const favicon = home?.favicon || '/icon-192.png';
  return {
    metadataBase: new URL(siteOrigin()),
    title: 'DPM FIPP UNIMA | Suara Mahasiswa, Dikawal Bersama',
    description:
      'Situs resmi DPM FIPP UNIMA. Kirim dan lacak aspirasi, baca berita dan kajian, isi survei, serta unduh dokumen DPM dan ORMAWA.',
    icons: { icon: favicon, apple: '/apple-touch-icon.png' },
    openGraph: {
      title: 'DPM FIPP UNIMA',
      description: 'Suara mahasiswa, dikawal bersama.',
      images: [
        {
          url: preview,
          alt: 'DPM FIPP UNIMA: suara mahasiswa, dikawal bersama.',
        },
      ],
      locale: 'id_ID',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: 'DPM FIPP UNIMA',
      description: 'Suara mahasiswa, dikawal bersama.',
      images: [preview],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Without it the browser asks for the data itself.
  const portal = await publicSnapshot().catch(() => null);
  return (
    <html lang="id">
      <body className={`${geist.variable} ${display.variable}`}>
        <PublicPortalProvider initial={portal}>{children}</PublicPortalProvider>
        <MotionStage />
      </body>
    </html>
  );
}
