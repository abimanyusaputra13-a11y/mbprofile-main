import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAuthenticatedUser } from '@/lib/auth';
import { getMyLearningDashboard } from '@/lib/actions/learning';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeading } from '@/components/ui/PageHeading';
import { Badge } from '@/components/ui/Badge';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { BookOpen, CheckCircle2, PlayCircle } from 'lucide-react';

export const instant = false;

export default async function StudentLearningDashboardPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) {
    redirect('/login?redirect=/dashboard/pembelajaran');
  }

  const { enrollments } = await getMyLearningDashboard();
  const completedCount = enrollments.filter((e) => e.completed_at !== null).length;
  const inProgressCount = enrollments.length - completedCount;

  return (
    <PageContainer>
      <div className="py-8 sm:py-12 space-y-8">
        <PageHeading
          titlePrefix="Pembelajaran"
          accentWord="Saya"
          description="Pantau kursus gratis yang sedang Anda ikuti, lanjutkan materi terakhir, dan selesaikan pembelajaran Anda."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
            <p className="text-xs font-semibold text-neutral-500">Total Kursus Diikuti</p>
            <p className="text-2xl font-extrabold text-neutral-900 mt-1">{enrollments.length}</p>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
            <p className="text-xs font-semibold text-neutral-500">Sedang Berjalan</p>
            <p className="text-2xl font-extrabold text-blue-600 mt-1">{inProgressCount}</p>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-neutral-200/90">
            <p className="text-xs font-semibold text-neutral-500">Selesai</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{completedCount}</p>
          </div>
        </div>

        {enrollments.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="size-8 text-blue-600" />}
            title="Belum Ada Kursus Diikuti"
            description="Jelajahi katalog Learning Center untuk mendaftar kursus gratis dari organisasi kampus."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {enrollments.map((enr: Record<string, unknown>) => {
              const course = enr.learning_courses as {
                title?: string;
                slug?: string;
                thumbnail_url?: string | null;
                organizations?: { name?: string };
              } | null;
              const percent = Number(enr.progressPercent || 0);
              const isDone = Boolean(enr.completed_at);

              return (
                <div
                  key={String(enr.id)}
                  className="bg-white rounded-3xl border border-neutral-200/90 shadow-xs overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-video bg-linear-to-br from-blue-600 to-indigo-700 overflow-hidden grid place-items-center">
                      {course?.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={course.thumbnail_url}
                          alt={course.title || ''}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <BookOpen className="size-10 text-white/80" />
                      )}
                    </div>
                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-blue-700 truncate">
                          {course?.organizations?.name || 'Organisasi'}
                        </span>
                        {isDone ? (
                          <Badge variant="green" size="sm">
                            <CheckCircle2 className="size-3 mr-1" /> Selesai
                          </Badge>
                        ) : (
                          <Badge variant="brand" size="sm">
                            {percent}%
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-neutral-900 line-clamp-2">
                        {course?.title || 'Kursus'}
                      </h3>
                      <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        {String(enr.completedLessons)}/{String(enr.totalLessons)} materi selesai
                      </p>
                    </div>
                  </div>

                  <div className="p-5 pt-0">
                    <Link href={`/learning/${course?.slug}/belajar`}>
                      <PrimaryButton variant="brand" size="sm" className="w-full justify-center">
                        <PlayCircle className="size-4" />
                        {isDone ? 'Tinjau Kembali' : 'Lanjutkan Belajar'}
                      </PrimaryButton>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PageContainer>
  );
}

