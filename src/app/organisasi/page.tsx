import React from 'react';
import { getPublicOrganizations } from '@/lib/actions/organizations';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { DirectoryClient } from './DirectoryClient';

export const instant = false;

export const metadata = {
  title: 'Direktori Organisasi Mahasiswa | Kantin MB ITS',
  description:
    'Temukan himpunan, UKM, komunitas akademik, dan laboratorium mahasiswa terverifikasi di Departemen Manajemen Bisnis ITS.',
};

export default async function OrganisasiDirectoryPage() {
  const { organizations, total, error } = await getPublicOrganizations({
    page: 1,
    pageSize: 9,
    sort: 'name_asc',
  });

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Direktori"
          accentWord="Organisasi"
          description="Jelajahi himpunan mahasiswa, UKM, komunitas, dan laboratorium riset terverifikasi di lingkungan kampus."
        />

        <DirectoryClient
          initialOrganizations={organizations}
          initialTotal={total}
          initialError={error}
        />
      </div>
    </PageContainer>
  );
}
