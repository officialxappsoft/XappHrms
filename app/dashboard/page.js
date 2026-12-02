import Nav from '@/components/Nav';
import Dashboard from '@/components/Dashboard';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const user = await requirePageUser({ permission: 'dashboard.view' });
  return (
    <>
      <Nav user={user} />
      <Dashboard currentUser={user} />
    </>
  );
}
