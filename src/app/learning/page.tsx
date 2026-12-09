import React from 'react';
import { getLearningCategories, getPublicLearningCourses } from '@/lib/actions/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { CatalogClient } from './CatalogClient';

export const instant = false;

export const metadata = {
  title: 'Learning Center | Kantin MB ITS',
  description: 'Katalog kursus video gratis dari organisasi mahasiswa terverifikasi di kampus.',
};

export default async function LearningCatalogPage() {
  const [{ items, total, error }, categories] = await Promise.all([
    getPublicLearningCourses({ page: 1, pageSize: 9, sort: 'newest' }),
    getLearningCategories(),
  ]);

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Kantin MB"
          accentWord="Learning"
          description="Pelajari keterampilan bisnis, kepemimpinan, pemasaran digital, dan riset secara gratis melalui kursus resmi dari organisasi kampus terverifikasi."
        />

        <CatalogClient
          initialItems={items}
          initialTotal={total}
          categories={categories}
          initialError={error}
        />
      </div>
    </PageContainer>
  );
}

