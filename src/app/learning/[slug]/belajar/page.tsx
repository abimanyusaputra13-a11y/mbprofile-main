import React from 'react';
import { redirect } from 'next/navigation';
import { getCoursePlayerData } from '@/lib/actions/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { ErrorState } from '@/components/ui/ErrorState';
import { CoursePlayerClient } from './CoursePlayerClient';

export const instant = false;

export default async function CoursePlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ video?: string }>;
}) {
  const { slug } = await params;
  const { video } = await searchParams;

  const data = await getCoursePlayerData(slug, video);

  if ('unauthenticated' in data && data.unauthenticated) {
    redirect(`/login?redirect=${encodeURIComponent(`/learning/${slug}/belajar`)}`);
  }

  if ('notEnrolled' in data && data.notEnrolled) {
    redirect(`/learning/${slug}`);
  }

  if ('error' in data && data.error) {
    return (
      <PageContainer>
        <div className="py-12">
          <ErrorState title="Tidak Dapat Membuka Materi" message={data.error} />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="py-6 sm:py-10">
        <CoursePlayerClient
          course={data.course!}
          enrollment={data.enrollment!}
          sections={data.sections!}
          videos={data.videos!}
          progress={data.progress!}
          currentVideo={data.currentVideo ?? null}
          playback={data.playback ?? null}
        />
      </div>
    </PageContainer>
  );
}

