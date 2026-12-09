import { ORGANIZATION_TYPES, type OrganizationType } from '@/types/organization';
import type { OrganizationRole } from '@/lib/auth/roles';

export function slugifyOrganizationName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getOrganizationTypeLabel(type: OrganizationType | string): string {
  const match = ORGANIZATION_TYPES.find((t) => t.value === type);
  return match?.label || type;
}

export function getOrganizationRoleLabel(role: OrganizationRole | string): string {
  const labels: Record<string, string> = {
    owner: 'Owner',
    administrator: 'Administrator',
    recruitment_manager: 'Manajer Rekrutmen',
    learning_manager: 'Manajer Pembelajaran',
    member: 'Anggota',
  };
  return labels[role] || role;
}

export function getRecruitmentWindowState(
  period: {
    recruitment_status: string;
    registration_open_at: string;
    registration_close_at: string;
    results_published_at?: string | null;
  },
  referenceTimeMs = Date.now()
) {
  const openMs = new Date(period.registration_open_at).getTime();
  const closeMs = new Date(period.registration_close_at).getTime();
  const isClosed =
    period.recruitment_status === 'closed' ||
    period.recruitment_status === 'archived' ||
    period.recruitment_status === 'draft' ||
    (period.recruitment_status === 'published' &&
      referenceTimeMs > closeMs &&
      Boolean(period.results_published_at));
  const isInProgress =
    !isClosed && period.recruitment_status === 'published' && referenceTimeMs > closeMs;
  const isUpcoming =
    !isClosed && !isInProgress && period.recruitment_status === 'published' && referenceTimeMs < openMs;
  const isOpen = !isClosed && !isInProgress && !isUpcoming;
  return { isClosed, isInProgress, isUpcoming, isOpen };
}

