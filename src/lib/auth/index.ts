export {
  GLOBAL_ROLES,
  ORGANIZATION_ROLES,
  GLOBAL_ROLE_PERMISSIONS,
  ORGANIZATION_ROLE_PERMISSIONS,
  hasGlobalPermission,
  hasOrganizationPermission,
  hasPermission,
  getOrganizationRole,
} from './roles';

export type {
  GlobalRole,
  OrganizationRole,
  Permission,
  OrganizationMembership,
  AuthContext,
} from './roles';

export {
  isUserPlatformAdmin,
  getAuthContext,
  requireAuthenticatedUser,
  requirePlatformAdmin,
  requirePermission,
  requireOrganizationPermission,
} from './session';

export type { AuthorizationCheckResult, ServerSupabaseClient } from './session';

export {
  getInstitutionVerificationConfig,
  evaluateInstitutionEmailHint,
  supabasePasswordProvider,
  campusSsoProvider,
} from './provider';

export type {
  AuthProviderId,
  InstitutionVerificationConfig,
  InstitutionEmailHintResult,
  IdentityProvider,
} from './provider';
