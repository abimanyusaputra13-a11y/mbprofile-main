import React from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { verifyAdminStatus } from '@/lib/supabase/auth';
import { getAdminAnnouncements } from '@/lib/actions/announcements';
import { AnnouncementManagementClient } from './AnnouncementManagementClient';

export const metadata = {
  title: 'Kelola Pengumuman & Agenda - Admin MB ITS',
};

export const instant = false;

export default async function AdminAnnouncementsPage() {
  await connection();
  const auth = await verifyAdminStatus();
  if (!auth.isAdmin) {
    redirect(
      auth.user
        ? '/admin/login?error=unauthorized'
        : '/admin/login?redirect=/admin/announcements'
    );
  }

  const { data: announcements, error } = await getAdminAnnouncements();

  return (
    <PageContainer>
      <AnnouncementManagementClient
        initialAnnouncements={announcements}
        error={error}
      />
    </PageContainer>
  );
}
