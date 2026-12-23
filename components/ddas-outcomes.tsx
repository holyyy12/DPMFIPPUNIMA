import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  formatPublicDate,
  type PublicPortalSnapshot,
} from '@/lib/public-portal';

/** What came of finished aspirations, in DPM's own words. Hidden while empty. */
export function DdasOutcomes({
  items = [],
  more,
}: {
  items?: PublicPortalSnapshot['outcomes'];
  more?: boolean;
}) {
  if (!items.length) return null;
  return (
    <section className="v5-shell r-section" id="hasil">
      <header className="r-head">
        <div>
          <h2>Hasil aspirasi yang selesai</h2>
          <p className="r-lead-copy">
            Ringkasan tindak lanjut DPM, tanpa identitas pelapor.
          </p>
        </div>
        {more && (
          <Link href="/ddas#hasil">
            Semua hasil <ArrowRight />
          </Link>
        )}
      </header>
      <ul className="r-outcomes">
        {items.slice(0, more ? 3 : 12).map((item) => (
          <li key={item.id}>
            <small>
              {[item.category, formatPublicDate(item.publishedAt)]
                .filter(Boolean)
                .join(' · ')}
            </small>
            <h3>{item.title}</h3>
            <p>{item.summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
