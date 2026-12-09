import { User } from '@supabase/supabase-js';
import { getAuthContext } from '@/lib/auth';

export interface AdminAuthResult {
  isAdmin: boolean;
  user: User | null;
  error?: string;
}

/**
 * Checks if the currently authenticated user is an authorized administrator.
 * Delegates to the centralized authorization context (`src/lib/auth`).
 */
export async function verifyAdminStatus(): Promise<AdminAuthResult> {
  const { context } = await getAuthContext();

  if (!context.isAuthenticated || !context.user) {
    return {
      isAdmin: false,
      user: null,
      error: context.error || 'Unauthenticated user.',
    };
  }

  if (!context.isPlatformAdmin) {
    return {
      isAdmin: false,
      user: context.user,
      error: 'Unauthorized: User is not registered in admin_users.',
    };
  }

  return {
    isAdmin: true,
    user: context.user,
  };
}
