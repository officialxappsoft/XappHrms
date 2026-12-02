import Nav from '@/components/Nav';
import ChangePasswordForm from '@/components/ChangePasswordForm';
import { requirePageUser } from '@/lib/pageGuard';

export const dynamic = 'force-dynamic';

export default async function ChangePasswordPage() {
  const user = await requirePageUser({ allowMustChangePassword: true });
  return (
    <>
      {!user.mustChangePassword && <Nav user={user} />}
      <ChangePasswordForm user={user} />
    </>
  );
}
