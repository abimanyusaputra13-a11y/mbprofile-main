/**
 * Configurable Authentication Provider & Institution Verification Interface.
 *
 * Designed so the current Supabase Email/Password provider can be extended
 * with a future campus SSO (OIDC / SAML) provider without changing UI or
 * authorization consumers. No campus email domain is hard-coded.
 */

export type AuthProviderId = 'supabase_password' | 'campus_sso';

export interface InstitutionVerificationConfig {
  /** Optional comma-separated list of institution email domains from env */
  allowedHintDomains: string[];
  /** Whether an external campus SSO provider is enabled */
  ssoEnabled: boolean;
  /** Display label for future SSO button */
  ssoProviderLabel: string;
}

export interface InstitutionEmailHintResult {
  configured: boolean;
  domainMatched: boolean;
  domain: string | null;
  /**
   * Email domain matching is strictly informational. It never proves active
   * student status and must never auto-verify an account on its own.
   */
  provesActiveStudentStatus: false;
}

export interface IdentityProvider {
  readonly id: AuthProviderId;
  readonly displayName: string;
  isConfigured(): boolean;
  getSsoAuthorizationUrl?(redirectTo: string): Promise<string | null>;
}

/**
 * Reads institution verification configuration from environment variables.
 * Never hard-codes a specific campus domain.
 */
export function getInstitutionVerificationConfig(): InstitutionVerificationConfig {
  const rawDomains = process.env.INSTITUTION_ALLOWED_EMAIL_DOMAINS || '';
  const allowedHintDomains = rawDomains
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);

  return {
    allowedHintDomains,
    ssoEnabled: process.env.INSTITUTION_SSO_ENABLED === 'true',
    ssoProviderLabel: process.env.INSTITUTION_SSO_LABEL?.trim() || 'Campus SSO',
  };
}

/**
 * Checks whether an email matches a configured institutional domain hint.
 * Always sets `provesActiveStudentStatus: false`.
 */
export function evaluateInstitutionEmailHint(
  email: string,
  config: InstitutionVerificationConfig = getInstitutionVerificationConfig()
): InstitutionEmailHintResult {
  const atIndex = email.lastIndexOf('@');
  const domain = atIndex > -1 ? email.slice(atIndex + 1).trim().toLowerCase() : null;

  if (config.allowedHintDomains.length === 0) {
    return {
      configured: false,
      domainMatched: false,
      domain,
      provesActiveStudentStatus: false,
    };
  }

  const domainMatched = Boolean(
    domain &&
      config.allowedHintDomains.some(
        (allowed) => domain === allowed || domain.endsWith(`.${allowed}`)
      )
  );

  return {
    configured: true,
    domainMatched,
    domain,
    provesActiveStudentStatus: false,
  };
}

export const supabasePasswordProvider: IdentityProvider = {
  id: 'supabase_password',
  displayName: 'Email & Kata Sandi',
  isConfigured() {
    return Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  },
};

export const campusSsoProvider: IdentityProvider = {
  id: 'campus_sso',
  displayName: getInstitutionVerificationConfig().ssoProviderLabel,
  isConfigured() {
    return getInstitutionVerificationConfig().ssoEnabled;
  },
  async getSsoAuthorizationUrl() {
    // Placeholder hook for Phase 1+ campus OIDC/SAML integration via Supabase Auth
    return null;
  },
};

