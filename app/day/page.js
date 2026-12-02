import Nav from '@/components/Nav';
import MyDay from '@/components/MyDay';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function DayPage() {
  const user = await requirePageUser();
  return (
    <>
      <Nav user={user} />
      <MyDay />
    </>
  );
}
