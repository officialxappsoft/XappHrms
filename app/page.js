import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getUser({ throwOnDbError: true });
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/change-password');
  redirect(hasPermission(user, 'dashboard.view') ? '/dashboard' : '/day');
}
