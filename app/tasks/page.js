import Nav from '@/components/Nav';
import TasksManager from '@/components/TasksManager';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function TasksPage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <TasksManager currentUser={user} />
    </>
  );
}
