import Nav from '@/components/Nav';
import LeavesManager from '@/components/LeavesManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function LeavesPage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <LeavesManager currentUser={user} />
    </>
  );
}
