import { redirect } from 'next/navigation';

// The surveys live in D-SIGHT. Shared links keep working.
export default function Page() {
  redirect('/d-sight#survei');
}
