import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasGlobalPermission,
  hasOrganizationPermission,
  hasPermission,
  getOrganizationRole,
  type AuthContext,
} from '../src/lib/auth/roles.ts';
import { evaluateInstitutionEmailHint } from '../src/lib/auth/provider.ts';
import {
  validateEmail,
  validatePasswordStrength,
  normalizeSafeRedirect,
  isSafeHttpOrRelativeUrl,
} from '../src/lib/validation.ts';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

function makeStudentContext(
  overrides: Partial<AuthContext> = {}
): AuthContext {
  return {
    isAuthenticated: true,
    user: { id: 'user-1', email: 'student@example.com' } as AuthContext['user'],
    globalRole: 'student',
    isPlatformAdmin: false,
    accountStatus: 'active',
    organizationMemberships: [],
    ...overrides,
  };
}

describe('Phase 1 Identity & RBAC Authorization', () => {
  it('enforces global role restrictions between student and platform_admin', () => {
    const student = makeStudentContext();
    assert.equal(hasGlobalPermission(student, 'profile.read_own'), true);
    assert.equal(hasGlobalPermission(student, 'profile.update_own'), true);
    assert.equal(hasGlobalPermission(student, 'admin:access'), false);
    assert.equal(hasGlobalPermission(student, 'courses:manage'), false);

    const admin = makeStudentContext({
      globalRole: 'platform_admin',
      isPlatformAdmin: true,
    });
    assert.equal(hasGlobalPermission(admin, 'admin:access'), true);
    assert.equal(hasGlobalPermission(admin, 'courses:manage'), true);
  });

  it('denies all permissions when account is suspended or unauthenticated', () => {
    const suspended = makeStudentContext({ accountStatus: 'suspended' });
    assert.equal(hasGlobalPermission(suspended, 'profile.read_own'), false);
    assert.equal(
      hasOrganizationPermission(suspended, ORG_A, 'organization.view'),
      false
    );

    const guest: AuthContext = {
      isAuthenticated: false,
      user: null,
      globalRole: null,
      isPlatformAdmin: false,
      accountStatus: 'active',
      organizationMemberships: [{ organizationId: ORG_A, role: 'owner' }],
    };
    assert.equal(hasPermission(guest, 'organization.view', { organizationId: ORG_A }), false);
  });

  it('isolates organization-scoped roles so Org A owner cannot access Org B', () => {
    const multiOrgStudent = makeStudentContext({
      organizationMemberships: [
        { organizationId: ORG_A, role: 'owner' },
        { organizationId: ORG_B, role: 'member' },
      ],
    });

    assert.equal(getOrganizationRole(multiOrgStudent, ORG_A), 'owner');
    assert.equal(getOrganizationRole(multiOrgStudent, ORG_B), 'member');

    // Org A owner has full org permissions in Org A
    assert.equal(
      hasOrganizationPermission(multiOrgStudent, ORG_A, 'organization.manage_members'),
      true
    );
    assert.equal(
      hasOrganizationPermission(multiOrgStudent, ORG_A, 'recruitment.create'),
      true
    );

    // Same user is only 'member' in Org B -> denied management permissions in Org B
    assert.equal(
      hasOrganizationPermission(multiOrgStudent, ORG_B, 'organization.view'),
      true
    );
    assert.equal(
      hasOrganizationPermission(multiOrgStudent, ORG_B, 'organization.manage_members'),
      false
    );
    assert.equal(
      hasOrganizationPermission(multiOrgStudent, ORG_B, 'recruitment.create'),
      false
    );

    // Unrelated Org C -> denied even organization.view
    assert.equal(
      hasOrganizationPermission(
        multiOrgStudent,
        '33333333-3333-4333-8333-333333333333',
        'organization.view'
      ),
      false
    );
  });

  it('enforces specialized organization roles (recruitment_manager & learning_manager)', () => {
    const recruiter = makeStudentContext({
      organizationMemberships: [{ organizationId: ORG_A, role: 'recruitment_manager' }],
    });
    assert.equal(
      hasPermission(recruiter, 'recruitment.review_applications', { organizationId: ORG_A }),
      true
    );
    assert.equal(
      hasPermission(recruiter, 'learning.create_course', { organizationId: ORG_A }),
      false
    );
    assert.equal(
      hasPermission(recruiter, 'organization.manage_members', { organizationId: ORG_A }),
      false
    );

    const instructor = makeStudentContext({
      organizationMemberships: [{ organizationId: ORG_A, role: 'learning_manager' }],
    });
    assert.equal(
      hasPermission(instructor, 'learning.publish_course', { organizationId: ORG_A }),
      true
    );
    assert.equal(
      hasPermission(instructor, 'recruitment.create', { organizationId: ORG_A }),
      false
    );
  });

  it('keeps institution email verification configurable and never auto-verifies', () => {
    const unconfigured = evaluateInstitutionEmailHint('user@example.com', {
      allowedHintDomains: [],
      ssoEnabled: false,
      ssoProviderLabel: 'Campus SSO',
    });
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.provesActiveStudentStatus, false);

    const matched = evaluateInstitutionEmailHint('student@student.example.ac.id', {
      allowedHintDomains: ['example.ac.id'],
      ssoEnabled: false,
      ssoProviderLabel: 'Campus SSO',
    });
    assert.equal(matched.configured, true);
    assert.equal(matched.domainMatched, true);
    assert.equal(matched.provesActiveStudentStatus, false);
  });

  it('validates auth inputs and blocks open redirects / unsafe URLs', () => {
    assert.equal(validateEmail('BadEmail').valid, false);
    assert.equal(validateEmail('Student@Example.COM').valid, true);

    assert.equal(validatePasswordStrength('short1').valid, false);
    assert.equal(validatePasswordStrength('onlyletters').valid, false);
    assert.equal(validatePasswordStrength('ValidPass1').valid, true);

    assert.equal(normalizeSafeRedirect('//evil.com', '/profile'), '/profile');
    assert.equal(normalizeSafeRedirect('https://evil.com', '/profile'), '/profile');
    assert.equal(normalizeSafeRedirect('/settings', '/profile'), '/settings');

    assert.equal(isSafeHttpOrRelativeUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpOrRelativeUrl('https://example.com/avatar.png'), true);
  });
});

