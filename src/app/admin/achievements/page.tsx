import React from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { verifyAdminStatus } from '@/lib/supabase/auth';
import { getAdminAchievements } from '@/lib/actions/achievements';
import { AchievementManagementClient } from './AchievementManagementClient';

export const metadata = {
  title: 'Kurasi Prestasi Mahasiswa - Admin MB ITS',
  description: 'Panel moderasi dan persetujuan pengajuan prestasi mahasiswa Departemen Manajemen Bisnis ITS',
};

export const instant = false;

export default async function AdminAchievementsPage() {
  await connection();
  const auth = await verifyAdminStatus();
  if (!auth.isAdmin) {
    redirect(
      auth.user
        ? '/admin/login?error=unauthorized'
        : '/admin/login?redirect=/admin/achievements'
    );
  }

  const { data: achievements, error } = await getAdminAchievements();

  return (
    <PageContainer>
      <AchievementManagementClient
        initialAchievements={achievements}
        error={error}
      />
    </PageContainer>
  );
}
