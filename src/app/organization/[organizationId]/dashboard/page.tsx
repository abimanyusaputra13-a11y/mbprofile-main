import React from 'react';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth';
import { getOrganizationDashboardData } from '@/lib/actions/organizations';
import { getOrganizationMembersAndInvitations } from '@/lib/actions/organization-members';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { OrganizationDashboardClient } from './OrganizationDashboardClient';

export const instant = false;

export default async function OrganizationDashboardPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'OrganizationDashboardPage',
  });

  if (!auth.authorized) {
    if (!auth.context.isAuthenticated) {
      redirect(`/login?redirect=/organization/${organizationId}/dashboard`);
    }
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState
            title="Akses Ditolak"
            message={auth.error || 'Anda tidak memiliki izin untuk mengakses dashboard organisasi ini.'}
          />
        </div>
      </PageContainer>
    );
  }

  const [dashboardData, membersData] = await Promise.all([
    getOrganizationDashboardData(organizationId),
    getOrganizationMembersAndInvitations(organizationId),
  ]);

  if (!dashboardData.organization) {
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState
            title="Organisasi Tidak Ditemukan"
            message={dashboardData.error || 'Data organisasi tidak tersedia.'}
          />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="py-8 sm:py-10">
        <OrganizationDashboardClient
          organization={dashboardData.organization}
          divisions={dashboardData.divisions}
          activities={dashboardData.activities}
          members={membersData.members}
          invitations={membersData.invitations}
          auditLogs={dashboardData.auditLogs}
          userRole={dashboardData.userRole}
        />
      </div>
    </PageContainer>
  );
}

