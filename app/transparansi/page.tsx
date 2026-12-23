import { redirect } from 'next/navigation';

// This page only repeated the menu. Shared links go to the official documents.
export default function Page() {
  redirect('/d-trace');
}
