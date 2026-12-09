import Nav from '@/components/Nav';
import AttendanceManager from '@/components/AttendanceManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function AttendancePage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <AttendanceManager currentUser={user} />
    </>
  );
}
