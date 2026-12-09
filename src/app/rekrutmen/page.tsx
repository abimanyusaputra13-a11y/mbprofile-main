import React from 'react';
import { getPublicRecruitments } from '@/lib/actions/recruitment';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { DirectoryClient } from './DirectoryClient';

export const instant = false;

export const metadata = {
  title: 'Direktori Rekrutmen Organisasi | Kantin MB ITS',
  description: 'Temukan peluang open recruitment organisasi mahasiswa terverifikasi di kampus.',
};

export default async function RekrutmenDirectoryPage() {
  const { items, total, error } = await getPublicRecruitments({
    page: 1,
    pageSize: 9,
    sort: 'deadline_asc',
  });

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Peluang"
          accentWord="Rekrutmen"
          description="Temukan open recruitment himpunan, UKM, komunitas, dan laboratorium mahasiswa terverifikasi serta pantau progres seleksi Anda secara transparan."
        />

        <DirectoryClient initialItems={items} initialTotal={total} initialError={error} />
      </div>
    </PageContainer>
  );
}

