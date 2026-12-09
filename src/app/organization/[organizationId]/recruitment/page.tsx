import React from 'react';
import { redirect } from 'next/navigation';
import { hasOrganizationPermission, requirePermission } from '@/lib/auth';
import { getOrganizationRecruitmentOverview } from '@/lib/actions/recruitment';
import { getOrganizationApplications } from '@/lib/actions/applications';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { OrgRecruitmentClient } from './OrgRecruitmentClient';

export const instant = false;

export default async function OrganizationRecruitmentPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'OrganizationRecruitmentPage',
  });

  if (!auth.authorized) {
    if (!auth.context.isAuthenticated) {
      redirect(`/login?redirect=/organization/${organizationId}/recruitment`);
    }
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState title="Akses Ditolak" message={auth.error} />
        </div>
      </PageContainer>
    );
  }

  const [overview, appsRes] = await Promise.all([
    getOrganizationRecruitmentOverview(organizationId),
    getOrganizationApplications(organizationId),
  ]);

  if ('error' in overview && overview.error) {
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState title="Gagal Memuat Rekrutmen" message={overview.error} />
        </div>
      </PageContainer>
    );
  }

  const canCreate = hasOrganizationPermission(
    auth.context,
    organizationId,
    'recruitment.create'
  );
  const canPublishResults = hasOrganizationPermission(
    auth.context,
    organizationId,
    'recruitment.publish_results'
  );

  return (
    <PageContainer>
      <div className="py-8 sm:py-10">
        <OrgRecruitmentClient
          organization={overview.organization!}
          periods={overview.periods!}
          positions={overview.positions!}
          stages={overview.stages!}
          divisions={overview.divisions!}
          applications={appsRes.applications || []}
          canCreate={canCreate}
          canPublishResults={canPublishResults}
        />
      </div>
    </PageContainer>
  );
}

