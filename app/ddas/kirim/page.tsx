import { redirect } from 'next/navigation';

// The form lives on /ddas. Shared links to this address keep working.
export default function Page() {
  redirect('/ddas#kirim-aspirasi');
}
