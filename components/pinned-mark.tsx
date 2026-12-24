import { Pin } from 'lucide-react';

/** Says why this news item stands in front of newer ones. */
export function PinnedMark() {
  return (
    <span className="r-pin">
      <Pin aria-hidden /> Disematkan
    </span>
  );
}
