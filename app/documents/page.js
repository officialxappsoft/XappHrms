import Nav from '@/components/Nav';
import SharedDocuments from '@/components/SharedDocuments';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function DocumentsPage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <SharedDocuments currentUser={user} />
    </>
  );
}
