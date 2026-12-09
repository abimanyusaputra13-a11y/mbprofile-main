import React from 'react';
import { redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getMySubmittedOrganizations } from '@/lib/actions/organizations';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { RegisterOrgClient } from './RegisterOrgClient';

export const instant = false;

export const metadata = {
  title: 'Daftarkan Organisasi | Kantin MB ITS',
  description: 'Ajukan pendaftaran organisasi mahasiswa untuk diverifikasi oleh Administrator Platform.',
};

export default async function RegisterOrganizationPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    redirect('/login?redirect=/organisasi/daftar');
  }

  const { organizations } = await getMySubmittedOrganizations();

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Daftarkan"
          accentWord="Organisasi"
          description="Daftarkan himpunan, UKM, komunitas, atau laboratorium Anda. Setelah disetujui Administrator Platform, Anda otomatis menjadi Owner dan memperoleh akses dashboard."
        />

        <RegisterOrgClient submissions={organizations} />
      </div>
    </PageContainer>
  );
}
