import React from 'react';
import { getAdminLearningCourses } from '@/lib/actions/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { AdminLearningClient } from './AdminLearningClient';

export const instant = false;

export default async function AdminLearningPage() {
  const { courses, error } = await getAdminLearningCourses();

  if (error) {
    return (
      <PageContainer>
        <ErrorState title="Gagal Memuat Kursus" message={error} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <AdminLearningClient courses={courses} />
    </PageContainer>
  );
}

