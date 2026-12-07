import { redirect } from 'next/navigation';
import Nav from '@/components/Nav';
import MyDay from '@/components/MyDay';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function DayPage() {
  const user = await requirePageUser();
  if (user.role === 'owner') redirect('/dashboard');
  return (
    <>
      <Nav user={user} />
      <MyDay />
    </>
  );
}
