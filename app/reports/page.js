import Nav from '@/components/Nav';
import ReportsManager from '@/components/ReportsManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <ReportsManager currentUser={user} />
    </>
  );
}
