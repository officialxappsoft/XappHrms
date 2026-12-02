import Nav from '@/components/Nav';
import EmployeesManager from '@/components/EmployeesManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const user = await requirePageUser({ anyPermission: ['employees.view', 'employees.manage'] });
  return (
    <>
      <Nav user={user} />
      <EmployeesManager currentUser={user} />
    </>
  );
}
