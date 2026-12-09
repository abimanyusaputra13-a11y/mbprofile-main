import type { User } from '@supabase/supabase-js';

export const GLOBAL_ROLES = ['platform_admin', 'student'] as const;
export type GlobalRole = (typeof GLOBAL_ROLES)[number];

export const ORGANIZATION_ROLES = [
  'owner',
  'administrator',
  'recruitment_manager',
  'learning_manager',
  'member',
] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export type Permission =
  // Self-service student / account permissions
  | 'profile.read_own'
  | 'profile.update_own'
  // Platform & academic administration
  | 'admin:access'
  | 'courses:manage'
  | 'courses:publish'
  | 'announcements:manage'
  | 'materials:manage'
  | 'materials:moderate'
  | 'achievements:moderate'
  | 'quizzes:manage'
  | 'lecturers:manage'
  // Organization-scoped capabilities (Phase 1+ RBAC)
  | 'organization.view'
  | 'organization.update'
  | 'organization.manage_members'
  | 'organization.manage_settings'
  | 'recruitment.create'
  | 'recruitment.update'
  | 'recruitment.review_applications'
  | 'recruitment.manage_stages'
  | 'recruitment.publish_results'
  | 'learning.create_course'
  | 'learning.update_course'
  | 'learning.publish_course'
  // Legacy aliases retained for Phase 0 compatibility
  | 'org:view'
  | 'org:settings:manage'
  | 'org:members:manage'
  | 'org:recruitment:manage'
  | 'org:learning:manage';

export interface OrganizationMembership {
  organizationId: string;
  role: OrganizationRole;
}

export interface AuthContext {
  isAuthenticated: boolean;
  user: User | null;
  globalRole: GlobalRole | null;
  isPlatformAdmin: boolean;
  accountStatus: 'active' | 'suspended';
  organizationMemberships: OrganizationMembership[];
  error?: string;
}

const ALL_ORG_PERMISSIONS: readonly Permission[] = [
  'organization.view',
  'organization.update',
  'organization.manage_members',
  'organization.manage_settings',
  'recruitment.create',
  'recruitment.update',
  'recruitment.review_applications',
  'recruitment.manage_stages',
  'recruitment.publish_results',
  'learning.create_course',
  'learning.update_course',
  'learning.publish_course',
  'org:view',
  'org:settings:manage',
  'org:members:manage',
  'org:recruitment:manage',
  'org:learning:manage',
];

export const GLOBAL_ROLE_PERMISSIONS: Record<GlobalRole, readonly Permission[]> = {
  platform_admin: [
    'profile.read_own',
    'profile.update_own',
    'admin:access',
    'courses:manage',
    'courses:publish',
    'announcements:manage',
    'materials:manage',
    'materials:moderate',
    'achievements:moderate',
    'quizzes:manage',
    'lecturers:manage',
    ...ALL_ORG_PERMISSIONS,
  ],
  student: ['profile.read_own', 'profile.update_own'],
};

export const ORGANIZATION_ROLE_PERMISSIONS: Record<OrganizationRole, readonly Permission[]> = {
  owner: [...ALL_ORG_PERMISSIONS],
  administrator: [...ALL_ORG_PERMISSIONS],
  recruitment_manager: [
    'organization.view',
    'org:view',
    'recruitment.create',
    'recruitment.update',
    'recruitment.review_applications',
    'recruitment.manage_stages',
    'org:recruitment:manage',
  ],
  learning_manager: [
    'organization.view',
    'org:view',
    'learning.create_course',
    'learning.update_course',
    'learning.publish_course',
    'org:learning:manage',
  ],
  member: ['organization.view', 'org:view'],
};

/**
 * Checks whether an authenticated context holds a permission via its global role.
 */
export function hasGlobalPermission(ctx: AuthContext, permission: Permission): boolean {
  if (!ctx.isAuthenticated || !ctx.globalRole || ctx.accountStatus === 'suspended') {
    return false;
  }
  return GLOBAL_ROLE_PERMISSIONS[ctx.globalRole].includes(permission);
}

/**
 * Returns the user's role within a specific organization, or null if not an active member.
 */
export function getOrganizationRole(
  ctx: AuthContext,
  organizationId: string
): OrganizationRole | null {
  if (!ctx.isAuthenticated || !organizationId || ctx.accountStatus === 'suspended') {
    return null;
  }
  const membership = ctx.organizationMemberships.find(
    (m) => m.organizationId === organizationId
  );
  return membership ? membership.role : null;
}

/**
 * Checks whether an authenticated context holds an organization-scoped permission
 * (either via platform_admin global override or an explicit organization membership).
 */
export function hasOrganizationPermission(
  ctx: AuthContext,
  organizationId: string,
  permission: Permission
): boolean {
  if (!ctx.isAuthenticated || !organizationId || ctx.accountStatus === 'suspended') {
    return false;
  }

  if (ctx.isPlatformAdmin) {
    return true;
  }

  const role = getOrganizationRole(ctx, organizationId);
  if (!role) {
    return false;
  }

  return ORGANIZATION_ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Unified permission check supporting global permissions and optional organization scope.
 */
export function hasPermission(
  ctx: AuthContext,
  permission: Permission,
  scope?: { organizationId?: string }
): boolean {
  if (scope?.organizationId) {
    return hasOrganizationPermission(ctx, scope.organizationId, permission);
  }
  return hasGlobalPermission(ctx, permission);
}
