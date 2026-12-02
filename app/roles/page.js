import Nav from '@/components/Nav';
import RolesManager from '@/components/RolesManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function RolesPage() {
  const user = await requirePageUser({ permission: 'roles.manage' });
  return (
    <>
      <Nav user={user} />
      <RolesManager />
    </>
  );
}
