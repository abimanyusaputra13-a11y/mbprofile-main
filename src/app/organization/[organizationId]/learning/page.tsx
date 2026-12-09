import React from 'react';
import { redirect } from 'next/navigation';
import { hasOrganizationPermission, requirePermission } from '@/lib/auth';
import { getOrgLearningDashboard } from '@/lib/actions/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { OrgLearningClient } from './OrgLearningClient';

export const instant = false;

export default async function OrganizationLearningPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'OrganizationLearningPage',
  });

  if (!auth.authorized) {
    if (!auth.context.isAuthenticated) {
      redirect(`/login?redirect=/organization/${organizationId}/learning`);
    }
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState title="Akses Ditolak" message={auth.error} />
        </div>
      </PageContainer>
    );
  }

  const data = await getOrgLearningDashboard(organizationId);
  if ('error' in data && data.error) {
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState title="Gagal Memuat Learning Center" message={data.error} />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="py-8 sm:py-10">
        <OrgLearningClient
          organization={data.organization!}
          categories={data.categories!}
          courses={data.courses!}
          sections={data.sections!}
          videos={data.videos!}
          canCreate={hasOrganizationPermission(auth.context, organizationId, 'learning.create_course')}
          canPublish={hasOrganizationPermission(auth.context, organizationId, 'learning.publish_course')}
        />
      </div>
    </PageContainer>
  );
}

