import React from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { verifyAdminStatus } from '@/lib/supabase/auth';
import { getAdminCourses } from '@/lib/actions/courses';
import { CourseListClient } from './CourseListClient';
import { isSupabaseConfigured } from '@/lib/supabase/client';

export const instant = false;

export default async function AdminDashboardPage() {
  await connection();
  const auth = await verifyAdminStatus();
  if (!auth.isAdmin) {
    redirect(auth.user ? '/admin/login?error=unauthorized' : '/admin/login?redirect=/admin');
  }

  const isConfigured = isSupabaseConfigured();
  const { data: courses, error } = await getAdminCourses();

  return (
    <PageContainer>
      <CourseListClient
        initialCourses={courses}
        error={error}
        isConfigured={isConfigured}
      />
    </PageContainer>
  );
}
