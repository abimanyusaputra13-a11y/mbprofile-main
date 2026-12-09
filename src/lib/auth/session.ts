import { connection } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { logSecurityEvent, logServerError } from '@/lib/errors';
import { isValidUuid } from '@/lib/validation';
import {
  AuthContext,
  ORGANIZATION_ROLES,
  OrganizationMembership,
  OrganizationRole,
  Permission,
  hasOrganizationPermission,
  hasPermission,
} from './roles';

export type ServerSupabaseClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type AuthorizationCheckResult =
  | {
      authorized: true;
      context: AuthContext;
      supabase: ServerSupabaseClient;
    }
  | {
      authorized: false;
      context: AuthContext;
      error: string;
    };

const UNAUTHENTICATED_CONTEXT: AuthContext = {
  isAuthenticated: false,
  user: null,
  globalRole: null,
  isPlatformAdmin: false,
  accountStatus: 'active',
  organizationMemberships: [],
};

function isMissingRelationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('does not exist'))
  );
}

/**
 * Checks whether a given userId exists in public.admin_users using an already-instantiated
 * Supabase client (safe for both request Server Actions and Next.js proxy).
 */
export async function isUserPlatformAdmin(
  supabase: SupabaseClient,
  userId: string
): Promise<{ isAdmin: boolean; error?: string }> {
  if (!userId) {
    return { isAdmin: false, error: 'Missing user ID.' };
  }

  const { data: adminRecord, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (adminError) {
    logServerError('isUserPlatformAdmin', adminError, { userId });
    return { isAdmin: false, error: 'Gagal memverifikasi status administrator.' };
  }

  return { isAdmin: Boolean(adminRecord) };
}

/**
 * Loads active organization memberships for a user.
 * Gracefully returns [] if Phase 1 migration has not yet been applied.
 */
async function loadOrganizationMemberships(
  supabase: SupabaseClient,
  userId: string
): Promise<OrganizationMembership[]> {
  const { data, error } = await supabase
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', userId)
    .eq('membership_status', 'active');

  if (error) {
    if (!isMissingRelationError(error)) {
      logServerError('loadOrganizationMemberships', error, { userId });
    }
    return [];
  }

  const validRoles = new Set<string>(ORGANIZATION_ROLES);
  return (data || [])
    .filter(
      (row): row is { organization_id: string; role: OrganizationRole } =>
        typeof row.organization_id === 'string' && validRoles.has(row.role)
    )
    .map((row) => ({
      organizationId: row.organization_id,
      role: row.role,
    }));
}

/**
 * Loads account_status from public.profiles. Defaults to 'active' if profile
 * row or table does not yet exist.
 */
async function loadAccountStatus(
  supabase: SupabaseClient,
  userId: string
): Promise<'active' | 'suspended'> {
  const { data, error } = await supabase
    .from('profiles')
    .select('account_status')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    if (!isMissingRelationError(error)) {
      logServerError('loadAccountStatus', error, { userId });
    }
    return 'active';
  }

  return data?.account_status === 'suspended' ? 'suspended' : 'active';
}

/**
 * Resolves the centralized AuthContext for the current incoming request.
 * Fails closed when Supabase is unconfigured or session verification fails.
 */
export async function getAuthContext(): Promise<{
  context: AuthContext;
  supabase: ServerSupabaseClient | null;
}> {
  await connection();
  const supabase = await createClient();

  if (!supabase) {
    return {
      context: {
        ...UNAUTHENTICATED_CONTEXT,
        error: 'Konfigurasi layanan autentikasi belum tersedia.',
      },
      supabase: null,
    };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      context: {
        ...UNAUTHENTICATED_CONTEXT,
        error: 'Sesi pengguna tidak ditemukan atau telah berakhir.',
      },
      supabase,
    };
  }

  const [adminStatus, organizationMemberships, accountStatus] = await Promise.all([
    isUserPlatformAdmin(supabase, user.id),
    loadOrganizationMemberships(supabase, user.id),
    loadAccountStatus(supabase, user.id),
  ]);

  const context: AuthContext = {
    isAuthenticated: true,
    user,
    globalRole: adminStatus.isAdmin ? 'platform_admin' : 'student',
    isPlatformAdmin: adminStatus.isAdmin,
    accountStatus,
    organizationMemberships,
    error: adminStatus.error,
  };

  return { context, supabase };
}

/**
 * Requires an authenticated, non-suspended Supabase user (student or platform_admin).
 */
export async function requireAuthenticatedUser(): Promise<AuthorizationCheckResult> {
  const { context, supabase } = await getAuthContext();

  if (!supabase || !context.isAuthenticated || !context.user) {
    return {
      authorized: false,
      context,
      error: 'Autentikasi diperlukan untuk mengakses sumber daya ini.',
    };
  }

  if (context.accountStatus === 'suspended') {
    logSecurityEvent('suspended_account_access', { userId: context.user.id });
    return {
      authorized: false,
      context,
      error: 'Akun Anda sedang dinonaktifkan. Hubungi administrator platform.',
    };
  }

  return {
    authorized: true,
    context,
    supabase,
  };
}

/**
 * Requires an authenticated platform administrator verified against public.admin_users.
 */
export async function requirePlatformAdmin(actionName?: string): Promise<AuthorizationCheckResult> {
  const { context, supabase } = await getAuthContext();

  if (!supabase || !context.isAuthenticated || !context.user) {
    logSecurityEvent('unauthorized_admin_attempt', {
      action: actionName || 'unknown',
      reason: 'unauthenticated',
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Silakan masuk sebagai administrator terlebih dahulu.',
    };
  }

  if (context.accountStatus === 'suspended') {
    logSecurityEvent('suspended_admin_attempt', {
      action: actionName || 'unknown',
      userId: context.user.id,
    });
    return {
      authorized: false,
      context,
      error: 'Akun Anda sedang dinonaktifkan.',
    };
  }

  if (!context.isPlatformAdmin) {
    logSecurityEvent('forbidden_admin_attempt', {
      action: actionName || 'unknown',
      userId: context.user.id,
      globalRole: context.globalRole,
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Akun Anda tidak memiliki hak akses administrator.',
    };
  }

  return {
    authorized: true,
    context,
    supabase,
  };
}

/**
 * Requires a specific capability permission, optionally scoped to an organization.
 */
export async function requirePermission(
  permission: Permission,
  scope?: { organizationId?: string; actionName?: string }
): Promise<AuthorizationCheckResult> {
  const { context, supabase } = await getAuthContext();

  if (!supabase || !context.isAuthenticated || !context.user) {
    logSecurityEvent('unauthorized_permission_attempt', {
      permission,
      action: scope?.actionName || 'unknown',
      reason: 'unauthenticated',
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Autentikasi diperlukan.',
    };
  }

  if (!hasPermission(context, permission, { organizationId: scope?.organizationId })) {
    logSecurityEvent('forbidden_permission_attempt', {
      permission,
      organizationId: scope?.organizationId,
      action: scope?.actionName || 'unknown',
      userId: context.user.id,
      globalRole: context.globalRole,
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Anda tidak memiliki izin untuk tindakan ini.',
    };
  }

  return {
    authorized: true,
    context,
    supabase,
  };
}

/**
 * Validates organizationId format and enforces an organization-scoped permission.
 */
export async function requireOrganizationPermission(
  organizationId: string,
  permission: Permission,
  actionName?: string
): Promise<AuthorizationCheckResult> {
  if (!isValidUuid(organizationId)) {
    return {
      authorized: false,
      context: UNAUTHENTICATED_CONTEXT,
      error: 'ID organisasi tidak valid.',
    };
  }

  const { context, supabase } = await getAuthContext();

  if (!supabase || !context.isAuthenticated || !context.user) {
    logSecurityEvent('unauthorized_org_attempt', {
      organizationId,
      permission,
      action: actionName || 'unknown',
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Autentikasi diperlukan.',
    };
  }

  if (!hasOrganizationPermission(context, organizationId, permission)) {
    logSecurityEvent('forbidden_org_attempt', {
      organizationId,
      permission,
      action: actionName || 'unknown',
      userId: context.user.id,
    });
    return {
      authorized: false,
      context,
      error: 'Akses ditolak: Anda tidak memiliki izin pada organisasi ini.',
    };
  }

  return {
    authorized: true,
    context,
    supabase,
  };
}
