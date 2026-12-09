import type { OrganizationRole } from '@/lib/auth/roles';
import type { MembershipStatus } from '@/types/identity';

export const ORGANIZATION_CATEGORIES = [
  'Himpunan Mahasiswa',
  'Unit Kegiatan Mahasiswa',
  'Komunitas Akademik',
  'Komunitas Minat & Bakat',
  'Laboratorium & Riset',
  'Biro & Lembaga',
  'Lainnya',
] as const;
export type OrganizationCategory = (typeof ORGANIZATION_CATEGORIES)[number];

export const ORGANIZATION_TYPES = [
  { value: 'student_union', label: 'Himpunan / Ormawa' },
  { value: 'club', label: 'UKM / Klub' },
  { value: 'community', label: 'Komunitas' },
  { value: 'laboratory', label: 'Laboratorium' },
  { value: 'committee', label: 'Kepanitiaan / Biro' },
  { value: 'other', label: 'Lainnya' },
] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number]['value'];

export type OrganizationVerificationStatus = 'pending' | 'verified' | 'rejected';
export type OrganizationPublicationStatus = 'draft' | 'published' | 'archived';
export type OrganizationActivityType = 'activity' | 'achievement' | 'event' | 'program';
export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';

export interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  full_description: string;
  logo_url: string | null;
  cover_image_url: string | null;
  category: OrganizationCategory;
  organization_type: OrganizationType;
  vision: string | null;
  mission: string | null;
  contact_email: string | null;
  instagram_url: string | null;
  website_url: string | null;
  campus: string;
  verification_status: OrganizationVerificationStatus;
  publication_status: OrganizationPublicationStatus;
  rejection_reason: string | null;
  verified_at: string | null;
  verified_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationVerificationRow {
  id: string;
  organization_id: string;
  submitted_by: string;
  supporting_document_path: string | null;
  supporting_notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface OrganizationDivisionRow {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string;
  lead_name: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationActivityRow {
  id: string;
  organization_id: string;
  title: string;
  activity_type: OrganizationActivityType;
  description: string;
  activity_date: string | null;
  location: string | null;
  image_url: string | null;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationInvitationRow {
  id: string;
  organization_id: string;
  invited_email: string;
  invited_user_id: string | null;
  role: OrganizationRole;
  status: InvitationStatus;
  token_hash: string;
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMemberWithProfile {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrganizationRole;
  membership_status: MembershipStatus;
  joined_at: string | null;
  profile: {
    full_name: string;
    student_id_number: string | null;
    study_program: string | null;
    avatar_url: string | null;
  } | null;
}

export interface OrganizationAuditLogRow {
  id: string;
  organization_id: string | null;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PublicOrganizationDetail {
  organization: OrganizationRow;
  divisions: OrganizationDivisionRow[];
  activities: OrganizationActivityRow[];
}

