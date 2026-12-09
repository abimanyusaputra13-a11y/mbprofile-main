import type { GlobalRole, OrganizationMembership, OrganizationRole } from '@/lib/auth/roles';

export type ProfileVerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type AccountStatus = 'active' | 'suspended';
export type MembershipStatus = 'active' | 'invited' | 'suspended' | 'removed';

export interface ProfileRow {
  id: string;
  full_name: string;
  student_id_number: string | null;
  avatar_url: string | null;
  study_program: string | null;
  faculty_or_department: string | null;
  enrollment_year: number | null;
  verification_status: ProfileVerificationStatus;
  account_status: AccountStatus;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentProfile {
  id: string;
  email: string;
  emailVerified: boolean;
  emailConfirmedAt: string | null;
  fullName: string;
  studentIdNumber: string;
  avatarUrl: string;
  studyProgram: string;
  facultyOrDepartment: string;
  enrollmentYear: number | null;
  verificationStatus: ProfileVerificationStatus;
  accountStatus: AccountStatus;
  verifiedAt: string | null;
  globalRole: GlobalRole;
  organizationMemberships: OrganizationMembership[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OrganizationMemberRow {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrganizationRole;
  membership_status: MembershipStatus;
  invited_by: string | null;
  joined_at: string | null;
  created_at: string;
  updated_at: string;
}

