import React from 'react';
import { getAdminOrganizationsData } from '@/lib/actions/organizations';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { AdminOrganizationsClient } from './AdminOrganizationsClient';

export const instant = false;

export default async function AdminOrganizationsPage() {
  const { organizations, verifications, error } = await getAdminOrganizationsData();

  if (error) {
    return (
      <PageContainer>
        <ErrorState title="Gagal Memuat Organisasi" message={error} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <AdminOrganizationsClient
        organizations={organizations}
        verifications={verifications}
      />
    </PageContainer>
  );
}

