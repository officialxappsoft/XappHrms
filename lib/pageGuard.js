import { redirect } from 'next/navigation';
import { getUser, publicUser } from './auth.js';
import { hasAnyPermission, hasPermission } from './permissions.js';

export async function requirePageUser({ permission, anyPermission, allowMustChangePassword = false } = {}) {
  const user = await getUser({ throwOnDbError: true });
  if (!user) redirect('/login');

  if (!allowMustChangePassword && user.mustChangePassword) {
    redirect('/change-password');
  }

  if (permission && !hasPermission(user, permission)) {
    redirect('/day');
  }

  if (anyPermission && !hasAnyPermission(user, anyPermission)) {
    redirect('/day');
  }

  return publicUser(user);
}
