import { redirect } from 'next/navigation';

// Its settings moved to the pages they belong to.
export default function Page() {
  redirect('/admin/site');
}
