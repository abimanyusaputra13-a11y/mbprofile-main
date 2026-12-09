import React from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { verifyAdminStatus } from '@/lib/supabase/auth';
import { getAdminMaterials } from '@/lib/actions/materials';
import { MaterialManagementClient } from './MaterialManagementClient';

export const metadata = {
  title: 'Kelola Materi & Bank Soal - Admin MB ITS',
};

export const instant = false;

export default async function AdminMaterialsPage() {
  await connection();
  const auth = await verifyAdminStatus();
  if (!auth.isAdmin) {
    redirect(
      auth.user
        ? '/admin/login?error=unauthorized'
        : '/admin/login?redirect=/admin/materials'
    );
  }

  const { data: materials, error } = await getAdminMaterials();

  return (
    <PageContainer>
      <MaterialManagementClient
        initialMaterials={materials}
        error={error}
      />
    </PageContainer>
  );
}
