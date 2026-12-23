import { redirect } from 'next/navigation';

// Tracking lives on /ddas. Shared links to this address keep working.
export default function Page() {
  redirect('/ddas#lacak-aspirasi');
}
