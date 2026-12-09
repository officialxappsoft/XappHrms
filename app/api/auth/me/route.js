import { NextResponse } from 'next/server';
import { protect, publicUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = protect(
  async (req, { user }) => NextResponse.json({ user: publicUser(user) }),
  { allowMustChangePassword: true }
);
